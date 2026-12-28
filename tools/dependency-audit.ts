import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { GhEnv, GhRunner } from './gh.ts';
import { githubRunUrl } from './github-run-url.ts';
import { isRecord } from './read-json-records.ts';
import { REPO_ROOT, runCommand } from './run-command.ts';
import { PRIORITY_NAMES, processGh, readClassification, setPriority, setType, type PriorityName } from './tracker.ts';

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 30_000;
const LISTED_PATHS = 20;

const WORKFLOW_AUTHOR = 'github-actions[bot]';
const FINDINGS_MARKER = '<!-- dependency-audit:findings -->';
const FAILURE_MARKER = '<!-- dependency-audit:failure -->';
const SECTION_START = '<!-- dependency-audit:start -->';
const SECTION_END = '<!-- dependency-audit:end -->';
const NOTE_START = '<!-- dependency-audit:note -->';
const NOTE_END = '<!-- dependency-audit:note-end -->';
const OUTBOX_START = '<!-- dependency-audit:outbox ';
const OUTBOX_END = ' -->';
const DATA_LINE = /<!-- dependency-audit:data ([A-Za-z0-9+/=]+) -->/;

const FINDINGS_TITLE = 'Vulnerable workspace dependencies';
const FAILURE_TITLE = 'Weekly dependency audit failed';

const SEVERITIES = ['info', 'low', 'moderate', 'high', 'critical'] as const;
type Severity = (typeof SEVERITIES)[number];
type Reported = 'moderate' | 'high' | 'critical';

const LABELS: Record<Reported, string> = { moderate: 'Moderate', high: 'High', critical: 'Critical' };
const PRIORITIES: Record<Reported, PriorityName> = { critical: 'P0', high: 'P1', moderate: 'P2' };

type Finding = {
  readonly name: string;
  readonly ghsa: string;
  readonly url: string;
  readonly severity: Reported;
  readonly patched: readonly string[];
  readonly versions: readonly string[];
  readonly paths: readonly string[];
};

type Recorded = {
  readonly name: string;
  readonly ghsa: string;
  readonly severity: Reported;
  readonly patched: string;
  readonly versions: string;
  readonly pathsDigest: string;
};

type OpenIssue = { readonly number: number; readonly body: string };

type Owed = {
  readonly type?: boolean;
  readonly priority?: PriorityName;
  readonly comments: readonly string[];
};

type Due = { readonly priority: PriorityName; readonly reason: string };

export type AuditDeps = {
  readonly audit: () => string;
  readonly env: GhEnv;
  readonly gh: GhRunner;
  readonly runUrl: string;
  readonly wait: (milliseconds: number) => Promise<unknown>;
  readonly log: (line: string) => void;
};

const textOf = (value: unknown): string => {
  if (typeof value !== 'string') throw new Error('an advisory lacks a text field');
  return value;
};

const listOf = (value: unknown): readonly unknown[] => {
  if (!Array.isArray(value)) throw new Error('an advisory lacks a list field');
  return value;
};

const recordOf = (value: unknown): Record<string, unknown> => {
  if (!isRecord(value)) throw new Error('the audit output has an unexpected shape');
  return value;
};

const isSeverity = (value: string): value is Severity => (SEVERITIES as readonly string[]).includes(value);

const isReported = (severity: Severity): severity is Reported => severity !== 'info' && severity !== 'low';

const rank = (severity: Severity): number => SEVERITIES.indexOf(severity);

const distinct = (values: readonly string[]): readonly string[] => [...new Set(values)].sort();

const compare = (left: string, right: string): number => (left < right ? -1 : Number(left > right));

const keyOf = (finding: { readonly name: string; readonly ghsa: string }): string => `${finding.name} ${finding.ghsa}`;

function parseAdvisory(value: unknown): Finding | undefined {
  const advisory = recordOf(value);
  const severity = textOf(advisory['severity']);
  if (!isSeverity(severity)) throw new Error(`unknown severity "${severity}"`);
  const resolved = listOf(advisory['findings']).map(recordOf);
  const finding = {
    name: textOf(advisory['module_name']),
    ghsa: textOf(advisory['github_advisory_id']),
    url: textOf(advisory['url']),
    patched: advisory['patched_versions'] === undefined || advisory['patched_versions'] === null ? [] : [textOf(advisory['patched_versions'])],
    versions: resolved.map((entry) => textOf(entry['version'])),
    paths: resolved.flatMap((entry) => listOf(entry['paths']).map(textOf)),
  };
  return isReported(severity) ? { ...finding, severity } : undefined;
}

function parseAudit(output: string): readonly Finding[] {
  const report = recordOf(JSON.parse(output));
  if ('error' in report) throw new Error(`the audit answered with an error: ${JSON.stringify(report['error'])}`);
  const merged = new Map<string, Finding>();
  for (const value of Object.values(recordOf(report['advisories']))) {
    const found = parseAdvisory(value);
    if (found === undefined) continue;
    const earlier = merged.get(keyOf(found));
    merged.set(keyOf(found), {
      ...found,
      severity: earlier !== undefined && rank(earlier.severity) > rank(found.severity) ? earlier.severity : found.severity,
      patched: distinct([...(earlier?.patched ?? []), ...found.patched]),
      versions: distinct([...(earlier?.versions ?? []), ...found.versions]),
      paths: distinct([...(earlier?.paths ?? []), ...found.paths]),
    });
  }
  return [...merged.values()].sort(
    (left, right) => rank(right.severity) - rank(left.severity) || compare(keyOf(left), keyOf(right)),
  );
}

async function readFindings(deps: AuditDeps): Promise<readonly Finding[] | undefined> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return parseAudit(deps.audit());
    } catch (error) {
      deps.log(`Audit attempt ${String(attempt)} of ${String(ATTEMPTS)} failed: ${String(error)}`);
      if (attempt < ATTEMPTS) await deps.wait(RETRY_DELAY_MS);
    }
  }
  return undefined;
}

const code = (value: string): string => `\`${value}\``;

const record = (finding: Finding): Recorded => ({
  name: finding.name,
  ghsa: finding.ghsa,
  severity: finding.severity,
  patched: finding.patched.join(' | '),
  versions: finding.versions.join(', '),
  pathsDigest: createHash('sha256').update(finding.paths.join('\n')).digest('hex').slice(0, 16),
});

function renderFinding(finding: Finding): string {
  const omitted = finding.paths.length - LISTED_PATHS;
  return [
    `### ${code(finding.name)}: ${LABELS[finding.severity]}, [${finding.ghsa}](${finding.url})`,
    '',
    `- Resolved versions: ${finding.versions.map(code).join(', ')}`,
    `- Reported patched range, to verify: ${finding.patched.length === 0 ? 'none published' : finding.patched.map(code).join(', ')}`,
    '- Dependency paths:',
    ...finding.paths.slice(0, LISTED_PATHS).map((entry) => `  - ${code(entry)}`),
    ...(omitted > 0 ? [`  - and ${String(omitted)} more, listed by ${code('pnpm audit')}`] : []),
  ].join('\n');
}

function renderSection(findings: readonly Finding[]): string {
  const data = encode(findings.map(record));
  return [
    SECTION_START,
    `<!-- dependency-audit:data ${data} -->`,
    '## Findings',
    '',
    'Written by the weekly dependency audit, which overwrites this section. Verify each patched range against its advisory before relying on it.',
    '',
    findings.map(renderFinding).join('\n\n'),
    SECTION_END,
  ].join('\n');
}

const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64');

const decode = (data: string): unknown => JSON.parse(Buffer.from(data, 'base64').toString('utf8'));

function blockOf(body: string, opening: string, closing: string): { readonly start: number; readonly end: number } | undefined {
  const start = body.indexOf(opening);
  const end = body.indexOf(closing, start + opening.length);
  return start === -1 || end === -1 ? undefined : { start, end: end + closing.length };
}

function withBlock(body: string, opening: string, closing: string, content: string | undefined): string {
  const found = blockOf(body, opening, closing);
  if (found === undefined) return content === undefined ? body : `${body}\n\n${content}`;
  const before = body.slice(0, found.start);
  const after = body.slice(found.end);
  return content === undefined ? `${before.replace(/(?:\r?\n)+$/, '')}${after}` : `${before}${content}${after}`;
}

function owedBy(body: string): Owed | undefined {
  const found = blockOf(body, OUTBOX_START, OUTBOX_END);
  return found === undefined ? undefined : (decode(body.slice(found.start + OUTBOX_START.length, found.end - OUTBOX_END.length)) as Owed);
}

const owing = (body: string, owed: Owed | undefined): string =>
  withBlock(body, OUTBOX_START, OUTBOX_END, owed === undefined ? undefined : `${OUTBOX_START}${encode(owed)}${OUTBOX_END}`);

function recordedIn(body: string): readonly Recorded[] {
  const section = blockOf(body, SECTION_START, SECTION_END);
  if (section === undefined) return [];
  const data = DATA_LINE.exec(body.slice(section.start, section.end))?.[1];
  return data === undefined ? [] : (decode(data) as readonly Recorded[]);
}

type Unset = { readonly type: boolean; readonly priority: string | undefined };

function unsetIn(body: string): Unset {
  const found = blockOf(body, NOTE_START, NOTE_END);
  const note = found === undefined ? '' : body.slice(found.start, found.end);
  return { type: note.includes('Issue Type'), priority: /Priority \((P\d)\)/.exec(note)?.[1] };
}

function noting(body: string, { type, priority }: Unset): string {
  const fields = [...(type ? ['Issue Type'] : []), ...(priority === undefined ? [] : [`Priority (${priority})`])];
  const note = `${NOTE_START}\nThe workflow could not set the ${fields.join(' and ')} of this issue. Set it by hand.\n${NOTE_END}`;
  return withBlock(body, NOTE_START, NOTE_END, fields.length === 0 ? undefined : note);
}

const CHANGEABLE = [
  ['severity', 'severity'],
  ['versions', 'resolved versions'],
  ['pathsDigest', 'dependency paths'],
  ['patched', 'patched range'],
] as const;

function describeChanges(before: readonly Recorded[], after: readonly Recorded[]): readonly string[] {
  const earlier = new Map(before.map((finding) => [keyOf(finding), finding]));
  const later = new Set(after.map(keyOf));
  const named = (finding: Recorded): string => `${code(finding.name)} ${finding.ghsa} (${LABELS[finding.severity]})`;
  return [
    ...after.filter((finding) => !earlier.has(keyOf(finding))).map((finding) => `- Added: ${named(finding)}`),
    ...before.filter((finding) => !later.has(keyOf(finding))).map((finding) => `- Removed: ${named(finding)}`),
    ...after.flatMap((finding) => {
      const old = earlier.get(keyOf(finding));
      if (old === undefined) return [];
      const changed = CHANGEABLE.filter(([key]) => old[key] !== finding[key]).map(([, label]) => label);
      return changed.length === 0 ? [] : [`- Changed: ${named(finding)}: ${changed.join(', ')}`];
    }),
  ];
}

const highest = (findings: readonly { readonly severity: Reported }[]): Reported | undefined =>
  findings.reduce<Reported | undefined>(
    (top, { severity }) => (top === undefined || rank(severity) > rank(top) ? severity : top),
    undefined,
  );

function listOpenIssues(deps: AuditDeps): readonly OpenIssue[] {
  const pages = JSON.parse(
    deps.gh(['api', '--paginate', '--slurp', `repos/{owner}/{repo}/issues?state=open&per_page=100&creator=${encodeURIComponent(WORKFLOW_AUTHOR)}`], deps.env),
  ) as readonly (readonly {
    readonly number: number;
    readonly body: string | null;
    readonly user: { readonly login: string } | null;
    readonly pull_request?: unknown;
  }[])[];
  return pages
    .flat()
    .filter((issue) => issue.pull_request === undefined && issue.user?.login === WORKFLOW_AUTHOR)
    .map((issue) => ({ number: issue.number, body: issue.body ?? '' }))
    .sort((left, right) => left.number - right.number);
}

const route = (issue: number): string => `repos/{owner}/{repo}/issues/${String(issue)}`;

function comment(issue: number, body: string, deps: AuditDeps): void {
  deps.gh(['api', '-X', 'POST', `${route(issue)}/comments`, '-f', `body=${body}`], deps.env);
}

function editBody(issue: number, body: string, deps: AuditDeps): void {
  deps.gh(['api', '-X', 'PATCH', route(issue), '-f', `body=${body}`], deps.env);
}

function close(issue: number, reason: string, deps: AuditDeps): void {
  comment(issue, reason, deps);
  deps.gh(['api', '-X', 'PATCH', route(issue), '-f', 'state=closed', '-f', 'state_reason=completed'], deps.env);
}

const priorityOf = (issue: number, deps: AuditDeps): string | undefined => readClassification(issue, deps).priority;

const priorityRank = (priority: string | undefined): number => PRIORITY_NAMES.findIndex((name) => name === priority);

const atLeast = (current: string | undefined, wanted: PriorityName): boolean =>
  priorityRank(current) !== -1 && priorityRank(current) <= priorityRank(wanted);

function applied(what: string, set: () => void, confirm: () => boolean, deps: AuditDeps): boolean {
  try {
    set();
    return true;
  } catch (error) {
    deps.log(`Setting the ${what} failed: ${String(error)}`);
  }
  try {
    return confirm();
  } catch (error) {
    deps.log(`The ${what} could not be read back: ${String(error)}`);
    return false;
  }
}

type Settled = { readonly noted: string | undefined; readonly reason?: string };

function givePriority(issue: number, due: Due, deps: AuditDeps): Settled {
  const given = applied(
    'Priority',
    () => { setPriority(issue, due.priority, deps); },
    () => priorityOf(issue, deps) === due.priority,
    deps,
  );
  return given ? { noted: undefined, reason: `Priority ${due.priority}: ${due.reason}` } : { noted: due.priority };
}

function settlePriority(
  issue: number,
  owed: PriorityName,
  due: Due | undefined,
  recovering: boolean,
  noted: string | undefined,
  deps: AuditDeps,
): Settled {
  let current: string | undefined;
  try {
    current = priorityOf(issue, deps);
  } catch (error) {
    deps.log(`The Priority could not be read: ${String(error)}`);
    return { noted: owed };
  }
  if (due === undefined) return { noted };
  if (current === undefined) return givePriority(issue, due, deps);
  if (due.priority !== owed) return { noted };
  if (current === owed) return { noted: undefined, reason: `Priority ${owed}: ${due.reason}` };
  if (atLeast(current, owed)) return { noted: undefined };
  return recovering ? { noted: owed } : givePriority(issue, due, deps);
}

function settle(issue: OpenIssue, due: Due | undefined, recovering: boolean, deps: AuditDeps): OpenIssue {
  const owed = owedBy(issue.body);
  if (owed === undefined) return issue;
  const unset = unsetIn(issue.body);
  const typeUnset =
    owed.type === true
      ? !applied(
          'Issue Type',
          () => { setType(issue.number, 'Bug', deps); },
          () => readClassification(issue.number, deps).type === 'Bug',
          deps,
        )
      : unset.type;
  const { noted, reason } =
    owed.priority === undefined
      ? { noted: unset.priority, reason: undefined }
      : settlePriority(issue.number, owed.priority, due, recovering, unset.priority, deps);
  for (const text of [...owed.comments, ...(reason === undefined ? [] : [reason])]) comment(issue.number, text, deps);
  const body = owing(noting(issue.body, { type: typeUnset, priority: noted }), undefined);
  editBody(issue.number, body, deps);
  return { number: issue.number, body };
}

function openBug(title: string, content: string, due: Due, deps: AuditDeps): void {
  const body = owing(content, { type: true, priority: due.priority, comments: [] });
  const number = Number(
    deps.gh(
      ['api', '-X', 'POST', 'repos/{owner}/{repo}/issues', '-f', `title=${title}`, '-f', `body=${body}`, '--jq', '.number'],
      deps.env,
    ),
  );
  settle({ number, body }, due, false, deps);
}

const severityDue = (severity: Reported): Due => ({
  priority: PRIORITIES[severity],
  reason: `the highest severity of the current findings is ${LABELS[severity]}.`,
});

const FAILURE_DUE: Due = { priority: 'P2', reason: 'advisories go unreported while the audit fails.' };

function heldAlready(issue: number, wanted: PriorityName, deps: AuditDeps): boolean {
  try {
    return atLeast(priorityOf(issue, deps), wanted);
  } catch (error) {
    deps.log(`The Priority could not be read: ${String(error)}`);
    return false;
  }
}

function updateFindings(issue: OpenIssue, findings: readonly Finding[], top: Reported, deps: AuditDeps): void {
  const before = recordedIn(issue.body);
  const changes = describeChanges(before, findings.map(record));
  if (changes.length === 0) return;
  const previous = highest(before);
  const rose = previous === undefined || rank(top) > rank(previous);
  const due = severityDue(top);
  const held = rose && heldAlready(issue.number, due.priority, deps);
  const owed: Owed = {
    ...(rose && !held ? { priority: due.priority } : {}),
    comments: [['The findings changed.', '', ...changes].join('\n')],
  };
  const section = withBlock(issue.body, SECTION_START, SECTION_END, renderSection(findings));
  const body = owing(held ? noting(section, { ...unsetIn(section), priority: undefined }) : section, owed);
  editBody(issue.number, body, deps);
  settle({ number: issue.number, body }, due, false, deps);
}

function reportFindings(findings: readonly Finding[], open: readonly OpenIssue[], deps: AuditDeps): void {
  const reported = open.filter((issue) => issue.body.includes(FINDINGS_MARKER));
  const top = highest(findings);
  if (top === undefined) {
    for (const issue of reported) {
      close(issue.number, `The audit of ${deps.runUrl} found no advisory of Moderate severity or higher.`, deps);
    }
    return;
  }
  const [current] = reported;
  if (current === undefined) {
    openBug(FINDINGS_TITLE, `${FINDINGS_MARKER}\n\n${renderSection(findings)}`, severityDue(top), deps);
    return;
  }
  updateFindings(current, findings, top, deps);
}

function reportFailure(open: readonly OpenIssue[], deps: AuditDeps): void {
  const failures = open.filter((issue) => issue.body.includes(FAILURE_MARKER));
  if (failures.length > 0) {
    for (const issue of failures) settle(issue, FAILURE_DUE, true, deps);
    return;
  }
  const body = [
    FAILURE_MARKER,
    '',
    `The weekly dependency audit gave no usable result in ${String(ATTEMPTS)} attempts, so nothing is known about the workspace dependencies: ${deps.runUrl}`,
    '',
    'See "Dependency audit" in `docs/DEPLOYMENT.md`. The next successful audit closes this issue.',
  ].join('\n');
  openBug(FAILURE_TITLE, body, FAILURE_DUE, deps);
}

export async function runDependencyAudit(deps: AuditDeps): Promise<{ readonly failed: boolean }> {
  const findings = await readFindings(deps);
  const listed = listOpenIssues(deps);
  if (findings === undefined) {
    reportFailure(listed, deps);
    return { failed: true };
  }
  const top = highest(findings);
  const open = listed.map((issue) => {
    if (issue.body.includes(FAILURE_MARKER)) return settle(issue, FAILURE_DUE, true, deps);
    if (!issue.body.includes(FINDINGS_MARKER)) return issue;
    return settle(issue, top === undefined ? undefined : severityDue(top), true, deps);
  });
  for (const issue of open.filter((candidate) => candidate.body.includes(FAILURE_MARKER))) {
    close(issue.number, `The audit succeeded again: ${deps.runUrl}`, deps);
  }
  reportFindings(findings, open, deps);
  deps.log(`${String(findings.length)} finding(s) of Moderate severity or higher.`);
  return { failed: false };
}

function auditWorkspace(): string {
  const run = runCommand('pnpm', ['audit', '--json'], REPO_ROOT);
  if (run.stderr !== '') console.error(run.stderr);
  return run.stdout;
}

if (import.meta.main) {
  const { failed } = await runDependencyAudit({
    audit: auditWorkspace,
    env: processGh.env,
    gh: processGh.gh,
    runUrl: githubRunUrl(process.env) ?? 'a local run',
    wait: (milliseconds) => delay(milliseconds),
    log: (line) => { console.log(line); },
  });
  if (failed) process.exit(1);
}
