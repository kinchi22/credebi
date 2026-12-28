import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { GhEnv, GhRunner } from './gh.ts';
import { githubRunUrl } from './github-run-url.ts';
import { isRecord } from './read-json-records.ts';
import { REPO_ROOT, runCommand } from './run-command.ts';
import { processGh, readClassification, setPriority, setType, type PriorityName } from './tracker.ts';

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 30_000;
const LISTED_PATHS = 20;

const WORKFLOW_AUTHOR = 'github-actions[bot]';
const FINDINGS_MARKER = '<!-- dependency-audit:findings -->';
const FAILURE_MARKER = '<!-- dependency-audit:failure -->';
const SECTION_START = '<!-- dependency-audit:start -->';
const SECTION_END = '<!-- dependency-audit:end -->';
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
  readonly paths: string;
};

type OpenIssue = { readonly number: number; readonly body: string };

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
  if (!isRecord(value) || Array.isArray(value)) throw new Error('the audit output has an unexpected shape');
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
    patched: [textOf(advisory['patched_versions'])],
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
  paths: createHash('sha256').update(finding.paths.join('\n')).digest('hex').slice(0, 16),
});

function renderFinding(finding: Finding): string {
  const omitted = finding.paths.length - LISTED_PATHS;
  return [
    `### ${code(finding.name)}: ${LABELS[finding.severity]}, [${finding.ghsa}](${finding.url})`,
    '',
    `- Resolved versions: ${finding.versions.map(code).join(', ')}`,
    `- Reported patched range, to verify: ${finding.patched.map(code).join(', ')}`,
    '- Dependency paths:',
    ...finding.paths.slice(0, LISTED_PATHS).map((entry) => `  - ${code(entry)}`),
    ...(omitted > 0 ? [`  - and ${String(omitted)} more, listed by ${code('pnpm audit')}`] : []),
  ].join('\n');
}

function renderSection(findings: readonly Finding[]): string {
  const data = Buffer.from(JSON.stringify(findings.map(record))).toString('base64');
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

function sectionOf(body: string): { readonly start: number; readonly end: number } | undefined {
  const start = body.indexOf(SECTION_START);
  const end = body.indexOf(SECTION_END, start);
  return start === -1 || end === -1 ? undefined : { start, end: end + SECTION_END.length };
}

function recordedIn(body: string): readonly Recorded[] {
  const section = sectionOf(body);
  if (section === undefined) return [];
  const data = DATA_LINE.exec(body.slice(section.start, section.end))?.[1];
  return data === undefined ? [] : (JSON.parse(Buffer.from(data, 'base64').toString('utf8')) as readonly Recorded[]);
}

function replaceSection(body: string, section: string): string {
  const found = sectionOf(body);
  if (found === undefined) return `${body}\n\n${section}`;
  return `${body.slice(0, found.start)}${section}${body.slice(found.end)}`;
}

const CHANGEABLE = [
  ['severity', 'severity'],
  ['versions', 'resolved versions'],
  ['paths', 'dependency paths'],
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
    deps.gh(['api', '--paginate', '--slurp', 'repos/{owner}/{repo}/issues?state=open&per_page=100'], deps.env),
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

function attempted(what: string, action: () => void, deps: AuditDeps): boolean {
  try {
    action();
    return true;
  } catch (error) {
    deps.log(`Could not set the ${what}: ${String(error)}`);
    return false;
  }
}

const unsetNote = (fields: string): string =>
  `The workflow could not set the ${fields} of this issue. Set it by hand.`;

function openBug(title: string, body: string, priority: PriorityName, reason: string, deps: AuditDeps): void {
  const issue = Number(
    deps.gh(
      ['api', '-X', 'POST', 'repos/{owner}/{repo}/issues', '-f', `title=${title}`, '-f', `body=${body}`, '--jq', '.number'],
      deps.env,
    ),
  );
  const typed = attempted('Issue Type', () => { setType(issue, 'Bug', deps); }, deps);
  const prioritised = attempted('Priority', () => { setPriority(issue, priority, deps); }, deps);
  const unset = [...(typed ? [] : ['Issue Type']), ...(prioritised ? [] : [`Priority (${priority})`])];
  if (unset.length > 0) editBody(issue, `${body}\n\n${unsetNote(unset.join(' and '))}`, deps);
  if (prioritised) comment(issue, `Priority ${priority}: ${reason}`, deps);
}

type Raise = 'raised' | 'kept' | 'refused';

function raisePriority(issue: number, priority: PriorityName, deps: AuditDeps): Raise {
  let outcome: Raise = 'kept';
  const done = attempted(
    'Priority',
    () => {
      const current = readClassification(issue, deps).priority;
      if (current !== undefined && current <= priority) return;
      setPriority(issue, priority, deps);
      outcome = 'raised';
    },
    deps,
  );
  return done ? outcome : 'refused';
}

const severityReason = (severity: Reported): string =>
  `the highest severity of the current findings is ${LABELS[severity]}.`;

function updateFindings(issue: OpenIssue, findings: readonly Finding[], top: Reported, deps: AuditDeps): void {
  const before = recordedIn(issue.body);
  const changes = describeChanges(before, findings.map(record));
  if (changes.length === 0) return;
  const previous = highest(before);
  const priority = PRIORITIES[top];
  const rose = previous === undefined || rank(top) > rank(previous);
  const raise = rose ? raisePriority(issue.number, priority, deps) : 'kept';
  const body = replaceSection(issue.body, renderSection(findings));
  const note = unsetNote(`Priority (${priority})`);
  editBody(issue.number, raise === 'refused' && !body.includes(note) ? `${body}\n\n${note}` : body, deps);
  comment(issue.number, ['The findings changed.', '', ...changes].join('\n'), deps);
  if (raise === 'raised') comment(issue.number, `Priority ${priority}: ${severityReason(top)}`, deps);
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
    openBug(FINDINGS_TITLE, `${FINDINGS_MARKER}\n\n${renderSection(findings)}`, PRIORITIES[top], severityReason(top), deps);
    return;
  }
  updateFindings(current, findings, top, deps);
}

function reportFailure(open: readonly OpenIssue[], deps: AuditDeps): void {
  if (open.some((issue) => issue.body.includes(FAILURE_MARKER))) return;
  const body = [
    FAILURE_MARKER,
    '',
    `The weekly dependency audit gave no usable result in ${String(ATTEMPTS)} attempts, so nothing is known about the workspace dependencies: ${deps.runUrl}`,
    '',
    'See "Dependency audit" in `docs/DEPLOYMENT.md`. The next successful audit closes this issue.',
  ].join('\n');
  openBug(FAILURE_TITLE, body, 'P2', 'advisories go unreported while the audit fails.', deps);
}

export async function runDependencyAudit(deps: AuditDeps): Promise<{ readonly failed: boolean }> {
  const findings = await readFindings(deps);
  const open = listOpenIssues(deps);
  if (findings === undefined) {
    reportFailure(open, deps);
    return { failed: true };
  }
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
