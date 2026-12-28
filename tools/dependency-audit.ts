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
const RECORD_LINE = /<!-- dependency-audit:data ([A-Za-z0-9+/=]+) -->/;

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

type ReportIssue = { readonly number: number; readonly body: string; readonly opened: boolean };

type Due = { readonly priority: PriorityName; readonly reason: string };

type Unset = { readonly type: boolean; readonly priority: string | undefined };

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
  const patched = advisory['patched_versions'] ?? undefined;
  const finding = {
    name: textOf(advisory['module_name']),
    ghsa: textOf(advisory['github_advisory_id']),
    url: textOf(advisory['url']),
    patched: patched === undefined ? [] : [textOf(patched)],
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

const digest = (value: string): string => createHash('sha256').update(value).digest('hex').slice(0, 16);

const toRecorded = (finding: Finding): Recorded => ({
  name: finding.name,
  ghsa: finding.ghsa,
  severity: finding.severity,
  patched: finding.patched.join(' | '),
  versions: finding.versions.join(', '),
  pathsDigest: digest(finding.paths.join('\n')),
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

const renderFindings = (findings: readonly Finding[]): string =>
  [
    '## Findings',
    '',
    'Written by the weekly dependency audit, which overwrites this section. Verify each patched range against its advisory before relying on it.',
    '',
    findings.map(renderFinding).join('\n\n'),
  ].join('\n');

const recordLine = (findings: readonly Recorded[]): string =>
  `<!-- dependency-audit:data ${Buffer.from(JSON.stringify(findings)).toString('base64')} -->`;

function recordedIn(body: string): readonly Recorded[] | undefined {
  const line = RECORD_LINE.exec(body)?.[1];
  return line === undefined ? undefined : (JSON.parse(Buffer.from(line, 'base64').toString('utf8')) as readonly Recorded[]);
}

const section = (content: string, recorded?: readonly Recorded[]): string =>
  [SECTION_START, ...(recorded === undefined ? [] : [recordLine(recorded)]), content, SECTION_END].join('\n');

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

const route = (issue: number): string => `repos/{owner}/{repo}/issues/${String(issue)}`;

function listOwnIssues(deps: AuditDeps): readonly ReportIssue[] {
  const pages = JSON.parse(
    deps.gh(
      ['api', '--paginate', '--slurp', `repos/{owner}/{repo}/issues?state=open&per_page=100&creator=${encodeURIComponent(WORKFLOW_AUTHOR)}`],
      deps.env,
    ),
  ) as readonly (readonly { readonly number: number; readonly body: string | null; readonly pull_request?: unknown }[])[];
  return pages
    .flat()
    .filter((issue) => issue.pull_request === undefined)
    .map((issue) => ({ number: issue.number, body: issue.body ?? '', opened: false }))
    .sort((left, right) => left.number - right.number);
}

function openBug(title: string, body: string, deps: AuditDeps): ReportIssue {
  const number = Number(
    deps.gh(
      ['api', '-X', 'POST', 'repos/{owner}/{repo}/issues', '-f', `title=${title}`, '-f', `body=${body}`, '--jq', '.number'],
      deps.env,
    ),
  );
  return { number, body, opened: true };
}

function comment(issue: number, text: string, deps: AuditDeps): void {
  deps.gh(['api', '-X', 'POST', `${route(issue)}/comments`, '-f', `body=${text}`], deps.env);
}

function close(issue: ReportIssue, reason: string, deps: AuditDeps): void {
  comment(issue.number, reason, deps);
  deps.gh(['api', '-X', 'PATCH', route(issue.number), '-f', 'state=closed', '-f', 'state_reason=completed'], deps.env);
}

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

const atLeast = (current: string | undefined, wanted: PriorityName): boolean => {
  const position = PRIORITY_NAMES.findIndex((name) => name === current);
  return position !== -1 && position <= PRIORITY_NAMES.indexOf(wanted);
};

function raisePriority(issue: ReportIssue, due: Due, refused: boolean, deps: AuditDeps): PriorityName | undefined {
  if (!issue.opened) {
    let current: string | undefined;
    try {
      current = readClassification(issue.number, deps).priority;
    } catch (error) {
      if (!refused) throw error;
      deps.log(`The Priority could not be read: ${String(error)}`);
      return due.priority;
    }
    if (atLeast(current, due.priority)) return undefined;
  }
  const set = applied(
    'Priority',
    () => { setPriority(issue.number, due.priority, deps); },
    () => readClassification(issue.number, deps).priority === due.priority,
    deps,
  );
  if (!set) return due.priority;
  comment(issue.number, `Priority ${due.priority}: ${due.reason}`, deps);
  return undefined;
}

function settle(issue: ReportIssue, findings: readonly Recorded[], content: string, due: Due, deps: AuditDeps): void {
  const recorded = recordedIn(issue.body);
  if (recorded !== undefined) {
    const changes = describeChanges(recorded, findings);
    if (changes.length === 0) return;
    comment(issue.number, ['The findings changed.', '', ...changes].join('\n'), deps);
  }

  const unset = unsetIn(issue.body);
  const typeUnset =
    recorded === undefined
      ? !applied(
          'Issue Type',
          () => { setType(issue.number, 'Bug', deps); },
          () => readClassification(issue.number, deps).type === 'Bug',
          deps,
        )
      : unset.type;

  const top = highest(findings);
  const rose = recorded === undefined || (top !== undefined && rank(top) > rank(highest(recorded) ?? 'info'));
  const refused = unset.priority !== undefined || (recorded === undefined && typeUnset);
  const priority = rose ? raisePriority(issue, due, refused, deps) : unset.priority;

  const body = noting(withBlock(issue.body, SECTION_START, SECTION_END, section(content, findings)), {
    type: typeUnset,
    priority,
  });
  deps.gh(['api', '-X', 'PATCH', route(issue.number), '-f', `body=${body}`], deps.env);
}

function reportFindings(findings: readonly Finding[], own: readonly ReportIssue[], deps: AuditDeps): void {
  const reported = own.filter((issue) => issue.body.includes(FINDINGS_MARKER));
  const top = highest(findings);
  if (top === undefined) {
    for (const issue of reported) {
      close(issue, `The audit of ${deps.runUrl} found no advisory of Moderate severity or higher.`, deps);
    }
    return;
  }
  const content = renderFindings(findings);
  const issue = reported[0] ?? openBug(FINDINGS_TITLE, `${FINDINGS_MARKER}\n\n${section(content)}`, deps);
  const due = { priority: PRIORITIES[top], reason: `the highest severity of the current findings is ${LABELS[top]}.` };
  settle(issue, findings.map(toRecorded), content, due, deps);
}

function reportFailure(own: readonly ReportIssue[], deps: AuditDeps): void {
  const content = [
    `The weekly dependency audit gave no usable result in ${String(ATTEMPTS)} attempts, so nothing is known about the workspace dependencies: ${deps.runUrl}`,
    '',
    'See "Dependency audit" in `docs/DEPLOYMENT.md`. The next successful audit closes this issue.',
  ].join('\n');
  const issue =
    own.find((candidate) => candidate.body.includes(FAILURE_MARKER)) ??
    openBug(FAILURE_TITLE, `${FAILURE_MARKER}\n\n${section(content)}`, deps);
  settle(issue, [], content, { priority: 'P2', reason: 'advisories go unreported while the audit fails.' }, deps);
}

export async function runDependencyAudit(deps: AuditDeps): Promise<{ readonly failed: boolean }> {
  const findings = await readFindings(deps);
  const own = listOwnIssues(deps);
  if (findings === undefined) {
    reportFailure(own, deps);
    return { failed: true };
  }
  for (const issue of own.filter((candidate) => candidate.body.includes(FAILURE_MARKER))) {
    close(issue, `The audit succeeded again: ${deps.runUrl}`, deps);
  }
  reportFindings(findings, own, deps);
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
