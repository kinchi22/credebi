import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runDependencyAudit } from '../dependency-audit';
import type { GhEnv } from '../gh';
import { REPO_ROOT } from '../run-command';

const BOT = 'github-actions[bot]';
const RUN_URL = 'https://github.com/kinchi22/credebi/actions/runs/42';
const PRIORITY_OF: Record<string, string> = {
  IFSSO_kgDOBVC66A: 'P0',
  IFSSO_kgDOBVC66Q: 'P1',
  IFSSO_kgDOBVC66g: 'P2',
  IFSSO_kgDOBVC66w: 'P3',
};

type Issue = {
  number: number;
  title: string;
  body: string;
  author: string;
  state: 'open' | 'closed';
  type: string | undefined;
  priority: string | undefined;
  comments: string[];
  edits: number;
};

function fakeGitHub() {
  const issues: Issue[] = [];
  const refused = { type: false, priority: false };
  let breaking: ((args: readonly string[]) => boolean) | undefined;

  const breakOn = (matches: (args: readonly string[]) => boolean): void => {
    breaking = matches;
  };
  let losing: ((args: readonly string[]) => boolean) | undefined;
  const loseResponseOn = (matches: (args: readonly string[]) => boolean): void => {
    losing = matches;
  };
  const mend = (): void => {
    breaking = undefined;
    losing = undefined;
  };

  const open = (title: string, body: string, author: string): Issue => {
    const issue: Issue = { number: issues.length + 1, title, body, author, state: 'open', type: undefined, priority: undefined, comments: [], edits: 0 };
    issues.push(issue);
    return issue;
  };

  const byNumber = (number: string): Issue => {
    const found = issues.find((issue) => issue.number === Number(number));
    if (found === undefined) throw new Error(`no issue ${number}`);
    return found;
  };

  const valueOf = (args: readonly string[], key: string): string | undefined =>
    args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1);

  const graphql = (args: readonly string[]): string => {
    const query = valueOf(args, 'query') ?? '';
    const number = valueOf(args, 'number');
    const target = valueOf(args, 'id')?.replace('node-', '');
    if (query.includes('updateIssueIssueType')) {
      if (refused.type) throw new Error('Resource not accessible by integration');
      byNumber(target ?? '').type = 'Bug';
      return '';
    }
    if (query.includes('setIssueFieldValue')) {
      if (refused.priority) throw new Error('Resource not accessible by integration');
      byNumber(target ?? '').priority = PRIORITY_OF[/singleSelectOptionId: "([^"]+)"/.exec(query)?.[1] ?? ''];
      return '';
    }
    if (query.includes('issueFieldValues')) {
      const issue = byNumber(number ?? '');
      const nodes = issue.priority === undefined ? [] : [{ name: issue.priority, field: { id: 'IFSS_kgDOAwkRRQ' } }];
      const type = issue.type === undefined ? null : { name: issue.type };
      return JSON.stringify({ data: { repository: { issue: { issueType: type, issueFieldValues: { nodes } } } } });
    }
    return `node-${number ?? ''}`;
  };

  const answer = (args: readonly string[]): string => {
    if (args[1] === 'graphql') return graphql(args);
    const route = args.find((arg) => arg.startsWith('repos/')) ?? '';
    const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
    const [, , , , number, sub] = route.split('?')[0]?.split('/') ?? [];
    if (method === 'GET' && sub === 'comments') {
      return byNumber(number ?? '').comments.flatMap((comment) => comment.match(/<!-- dependency-audit:step [^>]*-->/g) ?? []).join('\n');
    }
    if (method === 'GET') {
      const creator = new URLSearchParams(route.split('?')[1]).get('creator');
      const listed = issues
        .filter((issue) => issue.state === 'open' && (creator === null || issue.author === creator))
        .map((issue) => ({ number: issue.number, body: issue.body, user: { login: issue.author } }));
      return JSON.stringify([listed, [{ number: 900, body: null, user: { login: BOT } }]]);
    }
    if (method === 'POST' && number === undefined) {
      return String(open(valueOf(args, 'title') ?? '', valueOf(args, 'body') ?? '', BOT).number);
    }
    const issue = byNumber(number ?? '');
    if (sub === 'comments') {
      issue.comments.push(valueOf(args, 'body') ?? '');
      return '';
    }
    const body = valueOf(args, 'body');
    if (body !== undefined) {
      issue.body = body;
      issue.edits += 1;
    }
    if (valueOf(args, 'state') === 'closed') issue.state = 'closed';
    return '';
  };

  const gh = (args: readonly string[], _env: GhEnv): string => {
    if (breaking?.(args) === true) throw new Error('HTTP 502');
    const output = answer(args);
    if (losing?.(args) === true) throw new Error('HTTP 502');
    if (Buffer.byteLength(output) > 1024 * 1024) throw new Error('gh wrote more output than the buffer holds');
    return output;
  };

  return { gh, issues, refused, open, breakOn, loseResponseOn, mend };
}

const postsComment = (args: readonly string[]): boolean => args.some((arg) => arg.endsWith('/comments'));
const editsBody = (args: readonly string[]): boolean => args.includes('PATCH') && args.some((arg) => arg.startsWith('body='));
const setsPriority = (args: readonly string[]): boolean => args.some((arg) => arg.includes('setIssueFieldValue'));
const setsType = (args: readonly string[]): boolean => args.some((arg) => arg.includes('updateIssueIssueType'));
const readsPriority = (args: readonly string[]): boolean => args.some((arg) => arg.includes('issueFieldValues'));

type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical';

type Advisory = {
  readonly name: string;
  readonly ghsa: string;
  readonly severity: Severity;
  readonly patched?: string;
  readonly versions?: readonly string[];
  readonly paths?: readonly string[];
};

const report = (...advisories: readonly Advisory[]): string =>
  JSON.stringify({
    advisories: Object.fromEntries(
      advisories.map((advisory, index) => [
        String(index),
        {
          module_name: advisory.name,
          github_advisory_id: advisory.ghsa,
          severity: advisory.severity,
          url: `https://github.com/advisories/${advisory.ghsa}`,
          patched_versions: advisory.patched ?? '>=9.0.0',
          findings: (advisory.versions ?? ['1.0.0']).map((version) => ({ version, paths: advisory.paths ?? [`.>${advisory.name}`] })),
        },
      ]),
    ),
    metadata: { vulnerabilities: { info: 0, low: 0, moderate: 7, high: 7, critical: 7 } },
  });

const CLEAN = report();
const AUDIT_ERROR = JSON.stringify({ error: { code: 'ERR_PNPM_AUDIT_BAD_RESPONSE', message: 'down' } });

const glob: Advisory = { name: 'glob', ghsa: 'GHSA-glob', severity: 'moderate', patched: '>=14.0.0', versions: ['11.0.0'], paths: ['.>@types/node>glob'] };
const minimist: Advisory = { name: 'minimist', ghsa: 'GHSA-mini', severity: 'moderate' };

function harness() {
  const github = fakeGitHub();
  const run = async (...outputs: readonly string[]) => {
    const remaining = [...outputs];
    let attempts = 0;
    const result = await runDependencyAudit({
      audit: () => {
        attempts += 1;
        return remaining.shift() ?? outputs.at(-1) ?? '';
      },
      env: {},
      gh: github.gh,
      runUrl: RUN_URL,
      wait: () => Promise.resolve(),
      log: () => undefined,
    });
    return { ...result, attempts };
  };
  const only = (): Issue => {
    expect(github.issues).toHaveLength(1);
    return github.issues[0] as Issue;
  };
  return { ...github, run, only };
}

describe('the weekly dependency audit with findings', () => {
  it('opens nothing and succeeds when there is no finding, whatever the totals say', async () => {
    const { run, issues } = harness();
    expect((await run(CLEAN)).failed).toBe(false);
    expect(issues).toEqual([]);
  });

  it('opens nothing for Low and informational advisories alone', async () => {
    const { run, issues } = harness();
    await run(report({ ...glob, severity: 'low' }, { ...minimist, severity: 'info' }));
    expect(issues).toEqual([]);
  });

  it('opens one Bug naming each package, versions, paths, severity, advisory and patched range', async () => {
    const { run, only } = harness();
    await run(report(glob, { ...minimist, severity: 'low' }));
    const issue = only();
    expect(issue.type).toBe('Bug');
    for (const part of ['`glob`', 'Moderate', '`11.0.0`', '`.>@types/node>glob`', 'https://github.com/advisories/GHSA-glob', '`>=14.0.0`', 'verify']) {
      expect(issue.body).toContain(part);
    }
    expect(issue.body).not.toContain('GHSA-mini');
    expect(issue.body).not.toContain('could not');
  });

  it('merges one advisory reported twice for a package', async () => {
    const { run, only } = harness();
    await run(report(glob, { ...glob, versions: ['10.0.0'], patched: '>=13.0.7' }));
    const { body } = only();
    expect(body.match(/^### /gm)).toHaveLength(1);
    expect(body).toContain('`10.0.0`, `11.0.0`');
    expect(body).toContain('>=13.0.7');
    expect(body).toContain('>=14.0.0');
  });

  it('lists a bounded number of paths and says how many are left out', async () => {
    const { run, only } = harness();
    const paths = Array.from({ length: 25 }, (_, index) => `.>p${String(index).padStart(2, '0')}>glob`);
    await run(report({ ...glob, paths }));
    expect(only().body).toContain('5 more');
    expect(only().body).not.toContain('.>p24>glob');
  });

  it.each([
    ['critical', 'P0', 'Critical'],
    ['high', 'P1', 'High'],
    ['moderate', 'P2', 'Moderate'],
  ] as const)('sets a %s finding to %s with one reason comment', async (severity, priority, label) => {
    const { run, only } = harness();
    await run(report(minimist, { ...glob, severity }));
    expect(only().priority).toBe(priority);
    expect(only().comments).toEqual([expect.stringMatching(new RegExp(`^Priority ${priority}: .*${label}`))]);
  });

  it('makes no edit and no comment when the same findings come back in another order', async () => {
    const { run, only } = harness();
    await run(report(glob, minimist));
    const { body, edits } = only();
    const comments = [...only().comments];
    await run(report(minimist, glob));
    expect(only()).toMatchObject({ body, edits, comments });
  });

  it('replaces the marked section alone and names what was added, removed and changed', async () => {
    const { run, only } = harness();
    await run(report(glob, minimist));
    const issue = only();
    issue.body = `Decided in refinement.\r\n\r\n${issue.body}\r\n\r\nKeep this too.`;
    await run(report({ ...glob, versions: ['11.0.1'], paths: ['.>other>glob'] }, { name: 'qs', ghsa: 'GHSA-qs', severity: 'moderate' }));
    const { body, comments } = only();
    expect(body.startsWith('Decided in refinement.\r\n\r\n')).toBe(true);
    expect(body.endsWith('\r\n\r\nKeep this too.')).toBe(true);
    expect(body).toContain('`11.0.1`');
    expect(body).not.toContain('`11.0.0`');
    expect(body).not.toContain('GHSA-mini');
    const comment = comments.at(-1) ?? '';
    expect(comment).toMatch(/Added: `qs` GHSA-qs/);
    expect(comment).toMatch(/Removed: `minimist` GHSA-mini/);
    expect(comment).toMatch(/Changed: `glob` GHSA-glob .*resolved versions, dependency paths/);
    expect(comments).toHaveLength(2);
  });

  it('adds the section back to an issue whose section was removed, keeping the rest', async () => {
    const { run, only } = harness();
    await run(report(glob));
    only().body = `${only().body.split('<!-- dependency-audit:start -->')[0] ?? ''}Notes.`;
    await run(report(glob));
    expect(only().body).toContain('Notes.');
    expect(only().body).toContain('GHSA-glob');
  });

  it('raises the Priority when a more severe finding appears', async () => {
    const { run, only } = harness();
    await run(report(glob));
    await run(report(glob, { ...minimist, severity: 'critical' }));
    expect(only().priority).toBe('P0');
    expect(only().comments.filter((comment) => comment.startsWith('Priority P0:'))).toHaveLength(1);
  });

  it('does not lower the Priority when the severe finding goes', async () => {
    const { run, only } = harness();
    await run(report(glob, { ...minimist, severity: 'critical' }));
    await run(report(glob));
    expect(only().priority).toBe('P0');
    expect(only().comments.filter((comment) => comment.startsWith('Priority'))).toHaveLength(1);
  });

  it('leaves a higher Priority set by hand, and one lowered by hand while severity holds', async () => {
    const { run, only } = harness();
    await run(report(glob));
    only().priority = 'P0';
    await run(report(glob, { ...minimist, severity: 'high' }));
    expect(only().priority).toBe('P0');
    only().priority = 'P3';
    await run(report(glob, { ...minimist, severity: 'high' }, { name: 'qs', ghsa: 'GHSA-qs', severity: 'high' }));
    expect(only().priority).toBe('P3');
  });

  it.each([
    [{ type: true, priority: false }, 'Issue Type'],
    [{ type: false, priority: true }, 'Priority (P2)'],
    [{ type: true, priority: true }, 'Issue Type and Priority (P2)'],
  ])('still opens the issue and says in its body what could not be set: %j', async (refusal, missing) => {
    const { run, only, refused } = harness();
    Object.assign(refused, refusal);
    expect((await run(report(glob))).failed).toBe(false);
    expect(only().body).toContain(`could not set the ${missing}`);
    expect(only().body).toContain('GHSA-glob');
  });

  it('says so in the body when a Priority cannot be raised, naming the latest one once', async () => {
    const { run, only, refused } = harness();
    await run(report(glob));
    refused.priority = true;
    await run(report(glob, { ...minimist, severity: 'high' }));
    await run(report(glob, { ...minimist, severity: 'critical' }));
    await run(report(glob, { ...minimist, severity: 'critical' }));
    expect(only().body).not.toContain('Priority (P1)');
    expect(only().body).toContain('could not set the Priority (P0)');
    expect(only().body.match(/could not set the Priority \(P0\)/g)).toHaveLength(1);
  });

  it('closes the issue with a comment once no finding remains', async () => {
    const { run, only } = harness();
    await run(report(glob));
    await run(report({ ...glob, severity: 'low' }));
    expect(only().state).toBe('closed');
    expect(only().comments.at(-1)).toContain('no advisory');
  });

  it('opens a new issue for a finding that returns', async () => {
    const { run, issues } = harness();
    await run(report(glob));
    await run(CLEAN);
    await run(report(glob));
    expect(issues.map((issue) => issue.state)).toEqual(['closed', 'open']);
  });

  it('leaves an issue by another author that carries the marker', async () => {
    const { run, issues, open } = harness();
    const copy = open('Copied', '<!-- dependency-audit:findings -->', 'someone');
    await run(report(glob));
    await run(CLEAN);
    expect(copy).toMatchObject({ state: 'open', edits: 0, comments: [] });
    expect(issues).toHaveLength(2);
  });
});

describe('the weekly dependency audit that fails', () => {
  it('succeeds on a retry without opening a failure issue', async () => {
    const { run, only } = harness();
    const result = await run(AUDIT_ERROR, 'not json', report(glob));
    expect(result).toEqual({ failed: false, attempts: 3 });
    expect(only().title).not.toBe('Weekly dependency audit failed');
  });

  it.each([
    ['an error key', AUDIT_ERROR],
    ['output that does not parse', 'Segmentation fault'],
    ['no output', ''],
    ['no advisories', '{"metadata":{}}'],
    ['advisories that are a list', '{"advisories":[]}'],
    ['an unknown severity', report({ ...glob, severity: 'severe' as Severity })],
    ['an advisory without findings', '{"advisories":{"1":{"module_name":"a","severity":"high"}}}'],
  ])('fails after three attempts on %s', async (_name, output) => {
    const { run, only } = harness();
    expect(await run(output)).toEqual({ failed: true, attempts: 3 });
    const issue = only();
    expect(issue).toMatchObject({ title: 'Weekly dependency audit failed', type: 'Bug', priority: 'P2' });
    expect(issue.body).toContain(RUN_URL);
  });

  it('fails on an audit runner that throws', async () => {
    const github = fakeGitHub();
    const result = await runDependencyAudit({
      audit: () => {
        throw new Error('spawn failed');
      },
      env: {},
      gh: github.gh,
      runUrl: RUN_URL,
      wait: () => Promise.resolve(),
      log: () => undefined,
    });
    expect(result.failed).toBe(true);
    expect(github.issues).toHaveLength(1);
  });

  it('keeps one failure issue open over repeated failures', async () => {
    const { run, only } = harness();
    await run(AUDIT_ERROR);
    const { body, edits } = only();
    await run(AUDIT_ERROR);
    expect(only()).toMatchObject({ body, edits });
  });

  it('leaves the findings issue untouched', async () => {
    const { run, issues } = harness();
    await run(report(glob));
    const before = structuredClone(issues[0]);
    await run(AUDIT_ERROR);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toEqual(before);
  });

  it.each([
    ['without findings', CLEAN],
    ['with findings', report(glob)],
  ])('closes the failure issue after the next successful audit %s', async (_name, output) => {
    const { run, issues } = harness();
    await run(AUDIT_ERROR);
    await run(output);
    expect(issues[0]).toMatchObject({ state: 'closed', comments: [expect.stringMatching(/^Priority P2:/), expect.stringContaining(RUN_URL)] });
  });
});

describe('an advisory with no published fix', () => {
  const unpatched = (patched: null | undefined, severity: Severity): string => {
    const parsed = JSON.parse(report({ ...glob, severity }, { ...minimist, severity: 'high' })) as { advisories: Record<string, Record<string, unknown>> };
    Object.assign(parsed.advisories['0'] ?? {}, { patched_versions: patched });
    return JSON.stringify(parsed);
  };

  it.each([
    ['null', null],
    ['absent', undefined],
  ])('is a finding whose patched range is none published when it is %s', async (_name, patched) => {
    const { run, only } = harness();
    expect(await run(unpatched(patched, 'moderate'))).toEqual({ failed: false, attempts: 1 });
    expect(only().body).toContain('GHSA-glob');
    expect(only().body).toContain('Reported patched range, to verify: none published');
  });

  it.each([
    ['null', null],
    ['absent', undefined],
  ])('does not fail the audit or get reported when Low and %s', async (_name, patched) => {
    const { run, only } = harness();
    expect(await run(unpatched(patched, 'low'))).toEqual({ failed: false, attempts: 1 });
    expect(only().title).not.toBe('Weekly dependency audit failed');
    expect(only().body).not.toContain('GHSA-glob');
  });
});

describe('a run cut short by a gh failure', () => {
  const changed = report(glob, minimist);
  const severe = report(glob, { ...minimist, severity: 'critical' });
  const count = (comments: readonly string[], start: string): number => comments.filter((comment) => comment.startsWith(start)).length;

  it.each([
    ['the change comment', postsComment],
    ['the body edit', editsBody],
  ])('delivers the change comment on the next run after %s fails', async (_name, breaks) => {
    const { run, only, breakOn, mend } = harness();
    await run(report(glob));
    breakOn(breaks);
    await expect(run(changed)).rejects.toThrow('HTTP 502');
    mend();
    await run(changed);
    await run(changed);
    expect(count(only().comments, 'The findings changed.')).toBe(1);
    expect(only().body).toContain('GHSA-mini');
  });

  it('closes, saying so once, when the findings have gone meanwhile', async () => {
    const { run, only, breakOn, mend } = harness();
    await run(report(glob));
    breakOn((args) => args.includes('state=closed'));
    await expect(run(CLEAN)).rejects.toThrow('HTTP 502');
    mend();
    await run(CLEAN);
    expect(count(only().comments, 'The audit of')).toBe(1);
    expect(only().state).toBe('closed');
  });

  it.each([
    ['the comment', postsComment],
    ['the Priority', setsPriority],
  ])('still raises the Priority with its reason when %s fails', async (_name, breaks) => {
    const { run, only, breakOn, mend } = harness();
    await run(report(glob));
    breakOn(breaks);
    await run(severe).catch(() => undefined);
    mend();
    await run(severe);
    await run(report(glob, { ...minimist, severity: 'critical' }, { name: 'qs', ghsa: 'GHSA-qs', severity: 'low' }));
    expect(count(only().comments, 'The findings changed.')).toBe(1);
    if (breaks === postsComment) {
      expect(only().priority).toBe('P0');
      expect(count(only().comments, 'Priority P0:')).toBe(1);
    } else {
      expect(only().body).toContain('could not set the Priority (P0)');
    }
  });

  it.each([
    ['the body edit', editsBody],
    ['the comment', postsComment],
  ])('delivers the reason comment of a new issue after %s fails', async (_name, breaks) => {
    const { run, only, breakOn, mend } = harness();
    breakOn(breaks);
    await expect(run(report(glob))).rejects.toThrow('HTTP 502');
    mend();
    await run(report(glob));
    await run(report(glob));
    expect(count(only().comments, 'Priority P2:')).toBe(1);
    expect(only()).toMatchObject({ type: 'Bug', priority: 'P2' });
    expect(only().body).not.toContain('could not');
  });

  it('delivers the note of a new issue whose fields could not be set', async () => {
    const { run, only, refused, breakOn, mend } = harness();
    Object.assign(refused, { type: true, priority: true });
    breakOn(editsBody);
    await expect(run(report(glob))).rejects.toThrow('HTTP 502');
    mend();
    await run(report(glob));
    expect(only().body).toContain('could not set the Issue Type and Priority (P2)');
  });

  it('delivers the reason comment of a failure issue', async () => {
    const { run, only, breakOn, mend } = harness();
    breakOn(postsComment);
    await expect(run(AUDIT_ERROR)).rejects.toThrow('HTTP 502');
    mend();
    await run(AUDIT_ERROR);
    expect(count(only().comments, 'Priority P2:')).toBe(1);
  });
});

describe('the note that a field could not be set', () => {
  it('goes once a later run has set the Priority, keeping the text around it', async () => {
    const { run, only, refused } = harness();
    refused.priority = true;
    await run(report(glob));
    only().body = `${only().body}\n\nKeep this.`;
    refused.priority = false;
    await run(report(glob, { ...minimist, severity: 'high' }));
    expect(only().priority).toBe('P1');
    expect(only().body).not.toContain('could not');
    expect(only().body).toContain('Keep this.');
  });

  it('still names the Issue Type after the Priority alone is set', async () => {
    const { run, only, refused } = harness();
    Object.assign(refused, { type: true, priority: true });
    await run(report(glob));
    refused.priority = false;
    await run(report(glob, { ...minimist, severity: 'high' }));
    expect(only().body).toContain('could not set the Issue Type of');
    expect(only().body).not.toContain('Priority (');
  });
});

describe('a Priority the workflow did not set', () => {
  const high = report(glob, { ...minimist, severity: 'high' });
  const reasons = (comments: readonly string[]): readonly string[] => comments.filter((comment) => comment.startsWith('Priority'));

  it('gets no reason comment when it is already at the wanted value by hand', async () => {
    const { run, only } = harness();
    await run(report(glob));
    only().priority = 'P1';
    await run(high);
    expect(only().priority).toBe('P1');
    expect(reasons(only().comments)).toHaveLength(1);
  });

  it('gets none either when that run is cut short', async () => {
    const { run, only, breakOn, mend } = harness();
    await run(report(glob));
    only().priority = 'P1';
    breakOn(editsBody);
    await expect(run(high)).rejects.toThrow('HTTP 502');
    mend();
    await run(high);
    expect(reasons(only().comments)).toHaveLength(1);
  });

  it('gets none when the only read of the Priority fails', async () => {
    const { run, only, breakOn, mend } = harness();
    await run(report(glob));
    only().priority = 'P1';
    breakOn(readsPriority);
    await expect(run(high)).rejects.toThrow('HTTP 502');
    mend();
    await run(high);
    expect(reasons(only().comments)).toHaveLength(1);
  });
});

describe('a field GitHub set although its response failed', () => {
  it.each([
    ['Issue Type', setsType],
    ['Priority', setsPriority],
  ])('is not noted as unset when it is the %s of a new issue', async (_name, lost) => {
    const { run, only, loseResponseOn } = harness();
    loseResponseOn(lost);
    await run(report(glob));
    expect(only()).toMatchObject({ type: 'Bug', priority: 'P2' });
    expect(only().body).not.toContain('could not');
    expect(only().comments).toEqual([expect.stringMatching(/^Priority P2:/)]);
  });

  it('still gets its reason comment when a Priority is raised', async () => {
    const { run, only, loseResponseOn } = harness();
    await run(report(glob));
    loseResponseOn(setsPriority);
    await run(report(glob, { ...minimist, severity: 'high' }));
    expect(only().body).not.toContain('could not');
    expect(only().comments.at(-1)).toMatch(/^Priority P1:/);
  });
});

type Moment = 'before it takes effect' | 'after it takes effect';
type Then = 'the same findings' | 'a lower severity' | 'a higher severity' | 'the Priority set back' | 'the Priority set lower';

const THEN: readonly Then[] = ['the same findings', 'a lower severity', 'a higher severity', 'the Priority set back', 'the Priority set lower'];

const at = (severity: Severity): string => report(glob, { ...minimist, severity });

const RANK = ['P0', 'P1', 'P2', 'P3'];

async function cutShort(before: string | undefined, interrupted: string, call: number, moment: Moment) {
  const github = harness();
  if (before !== undefined) await github.run(before);
  let calls = 0;
  const nth = (): boolean => {
    calls += 1;
    return calls === call + 1;
  };
  if (moment === 'before it takes effect') github.breakOn(nth);
  else github.loseResponseOn(nth);
  const threw = await github.run(interrupted).then(
    () => false,
    () => true,
  );
  github.mend();
  return { github, absorbed: calls > call && !threw };
}

const table = Array.from({ length: 12 }, (_, call) =>
  (['before it takes effect', 'after it takes effect'] as const).flatMap((moment) => THEN.map((then) => [call, moment, then] as const)),
).flat();

function assertSettled(issue: Issue, reasonsBefore: readonly string[]): void {
  expect(issue).toMatchObject({ state: 'open', type: 'Bug' });
  expect(issue.body).not.toContain('could not');
  const reasons = issue.comments.filter((comment) => comment.startsWith('Priority'));
  expect(new Set(reasons).size).toBe(reasons.length);
  expect(reasons.slice(0, reasonsBefore.length)).toEqual(reasonsBefore);
}

async function assertNotedAsItStands(github: ReturnType<typeof harness>, findings: string): Promise<void> {
  const issue = github.only();
  expect(issue.body.includes('Issue Type')).toBe(issue.type === undefined);
  expect(issue.body.includes('Priority (P1)')).toBe(issue.priority !== 'P1');
  await assertSilent(github, findings);
}

async function assertSilent(github: ReturnType<typeof harness>, findings: string): Promise<void> {
  const settled = structuredClone(github.issues);
  await github.run(findings);
  expect(github.issues).toEqual(settled);
}

describe.each(table)('an update whose gh call %i fails %s, then %s', (call, moment, then) => {
  it('settles the issue against the current findings and then stays silent', async () => {
    const { github, absorbed } = await cutShort(report(glob), at('high'), call, moment);
    if (absorbed) return assertNotedAsItStands(github, at('high'));
    const announced = github.issues[0]?.comments.some((comment) => comment.startsWith('The findings changed.')) ?? false;
    const issue = github.issues[0] as Issue;
    const priority = issue.priority;
    const reasons = issue.comments.filter((comment) => comment.startsWith('Priority'));
    const explained = reasons.some((comment) => comment.startsWith('Priority P1:'));
    const next = then === 'a lower severity' ? at('moderate') : then === 'a higher severity' ? at('critical') : at('high');
    if (then === 'the Priority set back') issue.priority = 'P2';
    if (then === 'the Priority set lower') issue.priority = 'P3';

    await github.run(next);

    assertSettled(issue, reasons);
    const added = issue.comments.filter((comment) => comment.startsWith('Priority')).slice(reasons.length).map((comment) => comment.slice(0, 11));
    if (then === 'the same findings') {
      expect(issue.priority).toBe('P1');
      expect(issue.comments.filter((comment) => comment.startsWith('Priority P1:'))).toHaveLength(1);
      expect(issue.comments.some((comment) => comment.startsWith('The findings changed.') && comment.includes('GHSA-mini'))).toBe(true);
    }
    if (then === 'a lower severity') {
      expect(issue.priority).toBe(priority);
      expect(added).toEqual([]);
    }
    if (then === 'a higher severity') {
      expect(issue.priority).toBe('P0');
      expect(added).toEqual(['Priority P0']);
    }
    if (then === 'the Priority set back') {
      expect(issue.priority).toBe(explained ? 'P2' : 'P1');
    }
    if (then === 'the Priority set lower') {
      expect(issue.priority).toBe(announced ? 'P3' : 'P1');
      if (announced) expect(added).toEqual([]);
    }
    expect(RANK).toContain(issue.priority);
    await assertSilent(github, next);
  });
});

describe.each(table)('an opening whose gh call %i fails %s, then %s', (call, moment, then) => {
  it('settles one issue against the current findings and then stays silent', async () => {
    const { github, absorbed } = await cutShort(undefined, at('high'), call, moment);
    if (absorbed) return assertNotedAsItStands(github, at('high'));
    const existing = github.issues[0];
    const priority = existing?.priority;
    const reasons = existing?.comments.filter((comment) => comment.startsWith('Priority')) ?? [];
    const explained = reasons.length > 0;
    const next = then === 'a lower severity' ? at('moderate') : then === 'a higher severity' ? at('critical') : at('high');
    const lowered = then === 'the Priority set back' ? 'P2' : then === 'the Priority set lower' ? 'P3' : undefined;
    if (existing !== undefined && lowered !== undefined) existing.priority = lowered;

    await github.run(next);

    const issue = github.only();
    assertSettled(issue, reasons);
    if (then === 'the same findings') expect(issue.priority).toBe('P1');
    if (then === 'a lower severity') expect(issue.priority).toBe(priority ?? 'P2');
    if (then === 'a higher severity') expect(issue.priority).toBe('P0');
    if (lowered !== undefined && existing !== undefined) expect(issue.priority).toBe(lowered);
    if (lowered !== undefined && existing !== undefined && !explained) {
      expect(issue.comments.filter((comment) => comment.startsWith('Priority'))).toEqual([]);
    }
    await assertSilent(github, next);
  });
});

describe('a raise owed by a run cut short before the severity changed', () => {
  const critical = report(glob, { ...minimist, severity: 'critical' });
  const high = report(glob, { ...minimist, severity: 'high' });

  it('is settled against the current findings when setting and announcing it both failed', async () => {
    const { run, only, refused, breakOn, mend } = harness();
    await run(report(glob));
    refused.priority = true;
    breakOn(postsComment);
    await expect(run(critical)).rejects.toThrow('HTTP 502');
    mend();
    refused.priority = false;
    await run(high);
    expect(only().priority).toBe('P1');
    expect(only().comments.join('\n')).not.toContain('Priority P0');
  });

  it('is settled against the current findings when the last edit lost its response', async () => {
    const { run, only, loseResponseOn, mend } = harness();
    await run(report(glob));
    loseResponseOn(editsBody);
    await expect(run(critical)).rejects.toThrow('HTTP 502');
    mend();
    await run(high);
    expect(only().priority).toBe('P0');
    expect(only().body).not.toContain('could not');
  });
});

describe('a Priority that can be neither read nor set', () => {
  it('is noted on a new issue and does not stop later findings', async () => {
    const { run, only, refused, breakOn } = harness();
    refused.priority = true;
    breakOn(readsPriority);
    await run(report(glob));
    await run(report(glob, { ...minimist, severity: 'critical' }));
    expect(only().body).toContain('could not set the Priority (P0)');
    expect(only().body).toContain('GHSA-mini');
  });
});

describe('many open issues', () => {
  it('does not stop the audit finding its own', async () => {
    const { run, open, issues } = harness();
    for (let index = 0; index < 200; index += 1) open('Other', 'x'.repeat(10_000), 'someone');
    await run(report(glob));
    await run(CLEAN);
    expect(issues.at(-1)).toMatchObject({ author: BOT, state: 'closed' });
  });
});

describe('the dependency audit workflow', () => {
  const text = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'dependency-audit.yml'), 'utf8');

  it('runs on Mondays at 00:00 UTC and by hand, and on no pull request or push', () => {
    const triggers = /^on:\n((?: {2}.*\n|\n)+)/m.exec(text)?.[1] ?? '';
    expect(triggers.match(/^ {2}[a-z_]+:/gm)).toEqual(['  schedule:', '  workflow_dispatch:']);
    expect(triggers).toContain("- cron: '0 0 * * 1'");
  });

  it('does not overlap runs', () => {
    expect(text).toMatch(/^concurrency:\n {2}group: dependency-audit\n {2}cancel-in-progress: false\n/m);
  });

  it('holds only contents read and issues write, with no secret', () => {
    expect(/^permissions:\n((?: {2}.*\n)+)/m.exec(text)?.[1]).toBe('  contents: read\n  issues: write\n');
    expect(text.match(/permissions:/g)).toHaveLength(1);
    expect(text).not.toContain('secrets.');
  });

  it('audits main with the tool', () => {
    expect(text).toContain('ref: main');
    expect(text).toContain('run: node tools/dependency-audit.ts');
  });
});
