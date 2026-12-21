import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { appendToSummaries } from './advisory-summary.ts';
import { SPEC_ROOT } from './check-pr-isolation.ts';
import { bin } from './gates/run-gate.ts';
import { isRecord } from './read-json-records.ts';
import {
  isWellFormedSuite,
  type LivenessReport,
  noReport,
  type ReportSpec,
  type ReportSuite,
  parseShard,
  runPlaywright,
  type Shard,
  specsIn,
  testsIn,
} from './verify-e2e-liveness.ts';

const GROUPS = ['existing', 'feature'] as const;

export type Group = (typeof GROUPS)[number];

const DEFAULT_BASE = 'origin/main';

export type Rename = { readonly from: string; readonly to: string };

export type Classification = {
  readonly existing: readonly string[];
  readonly feature: readonly string[];
  readonly removed: readonly string[];
};

export type Comparison =
  | {
      readonly ok: true;
      readonly head: string;
      readonly mergeBase: string;
      readonly classification: Classification;
    }
  | { readonly ok: false; readonly problem: string };

const LABEL: Record<Group, string> = { existing: 'Existing specs', feature: 'Feature specs' };

const isRunnableSpec = (file: string): boolean =>
  file.startsWith(SPEC_ROOT) && /\.(spec|test)\.[cm]?[jt]sx?$/.test(file);

export function classifySpecFiles(
  baseline: readonly string[],
  current: readonly string[],
  renames: readonly Rename[],
): Classification {
  const inherited = new Set(baseline.filter(isRunnableSpec));
  const present = new Set(current.filter(isRunnableSpec));
  const renamed = renames.filter(({ from, to }) => inherited.has(from) && present.has(to));
  const carried = new Set(renamed.map(({ to }) => to));
  const moved = new Set(renamed.map(({ from }) => from));

  const sorted = (files: Iterable<string>): readonly string[] => [...files].sort();
  const isInherited = (file: string): boolean => inherited.has(file) || carried.has(file);

  return {
    existing: sorted([...present].filter(isInherited)),
    feature: sorted([...present].filter((file) => !isInherited(file))),
    removed: sorted([...inherited].filter((file) => !present.has(file) && !moved.has(file))),
  };
}

export type GitResult = { readonly ok: true; readonly stdout: string } | { readonly ok: false; readonly problem: string };

export function git(
  cwd: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): GitResult {
  const result = spawnSync('git', [...args], {
    cwd,
    env,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status === 0) return { ok: true, stdout: result.stdout };
  const reason = (result.error?.message ?? result.stderr).trim();
  return { ok: false, problem: `git ${args.join(' ')} failed: ${reason === '' ? `exit status ${String(result.status)}` : reason}` };
}

const nulSeparated = (text: string): readonly string[] => text.split('\0').filter((entry) => entry !== '');

function parseRenames(text: string): readonly Rename[] {
  const fields = nulSeparated(text);
  const renames: Rename[] = [];
  for (let index = 0; index < fields.length; index += 1) {
    const status = fields[index] ?? '';
    if (status.startsWith('R') || status.startsWith('C')) {
      const from = fields[index + 1] ?? '';
      const to = fields[index + 2] ?? '';
      if (status.startsWith('R')) renames.push({ from, to });
      index += 2;
    } else {
      index += 1;
    }
  }
  return renames;
}

const unresolved = (cwd: string, baseRef: string): string => {
  const shallow = git(cwd, ['rev-parse', '--is-shallow-repository']);
  const hint =
    shallow.ok && shallow.stdout.trim() === 'true'
      ? ' This clone is shallow, so its history may be too short to reach the merge-base: fetch the whole history.'
      : '';
  return `${baseRef} and HEAD have no merge-base in this clone.${hint}`;
};

export type MergeBase =
  | { readonly ok: true; readonly head: string; readonly mergeBase: string }
  | { readonly ok: false; readonly problem: string };

export function findMergeBase(cwd: string, baseRef: string): MergeBase {
  const base = git(cwd, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${baseRef}^{commit}`]);
  if (!base.ok) {
    return {
      ok: false,
      problem: `${baseRef} does not name a commit here: the base reference is missing. Fetch it first.`,
    };
  }
  const head = git(cwd, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (!head.ok) return head;

  const mergeBase = git(cwd, ['merge-base', base.stdout.trim(), head.stdout.trim()]);
  if (!mergeBase.ok) return { ok: false, problem: unresolved(cwd, baseRef) };
  return { ok: true, head: head.stdout.trim(), mergeBase: mergeBase.stdout.trim() };
}

export function compareWithBase(cwd: string, baseRef: string): Comparison {
  const found = findMergeBase(cwd, baseRef);
  if (!found.ok) return found;

  const [from, to] = [found.mergeBase, found.head];
  const baseline = git(cwd, ['ls-tree', '-r', '-z', '--name-only', from, '--', SPEC_ROOT]);
  if (!baseline.ok) return baseline;
  const current = git(cwd, ['ls-tree', '-r', '-z', '--name-only', to, '--', SPEC_ROOT]);
  if (!current.ok) return current;
  const diff = git(cwd, ['diff', '-z', '--name-status', '-M', '--no-ext-diff', from, to, '--', SPEC_ROOT]);
  if (!diff.ok) return diff;

  return {
    ok: true,
    head: to,
    mergeBase: from,
    classification: classifySpecFiles(
      nulSeparated(baseline.stdout),
      nulSeparated(current.stdout),
      parseRenames(diff.stdout),
    ),
  };
}

const listed = (heading: string, files: readonly string[]): readonly string[] => [
  `${heading} (${String(files.length)}):`,
  ...(files.length === 0 ? ['  none'] : files.map((file) => `  ${file}`)),
];

function describeComparison(group: Group, baseRef: string, comparison: Comparison & { ok: true }): string {
  const { classification } = comparison;
  return [
    `Advisory group: ${group}.`,
    `Compared ${comparison.head} with its merge-base with ${baseRef}, ${comparison.mergeBase}.`,
    ...listed('Feature specs, spec files added since the merge-base', classification.feature),
    ...listed('Existing specs, spec files the merge-base already had', classification.existing),
    ...listed('Removed spec files, which no group runs and none counts as passing', classification.removed),
  ].join('\n');
}

type TestState = 'passed' | 'failed' | 'flaky' | 'skipped' | 'not run';

type ReportedStatus = {
  readonly status: string;
  readonly expectedStatus?: string | undefined;
  readonly annotations?: readonly { readonly type: string }[] | undefined;
};

const DELIBERATE_SKIPS: readonly string[] = ['skip', 'fixme'];

const isDeliberateSkip = ({ expectedStatus, annotations }: ReportedStatus): boolean =>
  expectedStatus === 'skipped' || (annotations ?? []).some(({ type }) => DELIBERATE_SKIPS.includes(type));

const stateOfStatus = (test: ReportedStatus): TestState => {
  if (test.status === 'expected') return 'passed';
  if (test.status === 'unexpected') return 'failed';
  if (test.status === 'flaky') return 'flaky';
  return isDeliberateSkip(test) ? 'skipped' : 'not run';
};

const WORST_FIRST: readonly TestState[] = ['failed', 'not run', 'flaky', 'skipped', 'passed'];

type NamedState = { readonly name: string; readonly state: TestState };

function testStatesIn(suites: readonly ReportSuite[]): ReadonlyMap<string, NamedState> {
  const found = new Map<string, { name: string; states: TestState[] }>();
  for (const { spec, test, describePath } of testsIn(suites)) {
    const project = test.projectName ?? '';
    const path = [spec.file, ...describePath, spec.title];
    const key = JSON.stringify([...path, project]);
    const entry = found.get(key) ?? {
      name: `${path.join(' > ')}${project === '' ? '' : ` [${project}]`}`,
      states: [],
    };
    entry.states.push(stateOfStatus(test));
    found.set(key, entry);
  }
  const states = new Map<string, NamedState>();
  for (const [key, { name, states: seen }] of found) {
    const state = WORST_FIRST.find((candidate) => seen.includes(candidate));
    if (state !== undefined) states.set(key, { name, state });
  }
  return states;
}

type BaselineRead =
  | { readonly ok: true; readonly suites: readonly ReportSuite[] }
  | { readonly ok: false; readonly problem: string };

function readBaseline(file: string): BaselineRead {
  if (!existsSync(file)) return { ok: false, problem: `${file} does not exist` };
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { ok: false, problem: `${file} cannot be read as JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  const suites = isRecord(parsed) ? parsed['suites'] : undefined;
  if (!Array.isArray(suites)) return { ok: false, problem: `${file} is not a Playwright JSON report` };
  if (!suites.every(isWellFormedSuite)) return { ok: false, problem: `${file} has suites or specs that are not those of a Playwright JSON report` };
  return { ok: true, suites };
}

type TestChange = { readonly test: string; readonly baseline: TestState | undefined; readonly run: TestState | undefined };

const NEW_HEADING = 'New, absent from the baseline';

const GONE_HEADING = 'Gone, on the baseline and absent from this run';

const changeLines = (heading: string, changes: readonly TestChange[]): readonly string[] => [
  `${heading} (${String(changes.length)}):`,
  ...(changes.length === 0
    ? ['  none']
    : changes.map(({ test, baseline, run }) => `  ${test}: baseline ${baseline ?? 'none'}, this run ${run ?? 'none'}`)),
];

const INCONCLUSIVE_HEADING = 'Inconclusive';

const CHANGE_GROUPS = ['Turned to passing', 'Turned to failing', 'Unchanged', 'Other change', INCONCLUSIVE_HEADING] as const;

function changeGroup(was: TestState, run: TestState): (typeof CHANGE_GROUPS)[number] {
  if (was === 'not run' || run === 'not run') return INCONCLUSIVE_HEADING;
  if (was === run) return 'Unchanged';
  if (run === 'passed') return 'Turned to passing';
  if (was === 'passed' && run === 'failed') return 'Turned to failing';
  return 'Other change';
}

export function compareWithBaseline(baselineFile: string, report: LivenessReport): readonly string[] {
  const baseline = readBaseline(baselineFile);
  const current = testStatesIn(report.suites);
  const byName = (a: TestChange, b: TestChange): number => a.test.localeCompare(b.test);

  if (!baseline.ok) {
    const everyTest = [...current.values()].map(({ name, state }) => ({ test: name, baseline: undefined, run: state }));
    return [
      `No baseline: ${baseline.problem}. Nothing is compared, so every test is new and no test counts as turned to passing.`,
      ...changeLines(NEW_HEADING, everyTest.sort(byName)),
    ];
  }

  const before = testStatesIn(baseline.suites);
  const unrunInBaseline = [...before.values()].filter(({ state }) => state === 'not run').length;
  const grouped = new Map<string, TestChange[]>([...CHANGE_GROUPS, NEW_HEADING, GONE_HEADING].map((group) => [group, []]));
  for (const [key, now] of current) {
    const was = before.get(key);
    const group = was === undefined ? NEW_HEADING : changeGroup(was.state, now.state);
    grouped.get(group)?.push({ test: now.name, baseline: was?.state, run: now.state });
  }
  for (const [key, was] of before) {
    if (!current.has(key)) grouped.get(GONE_HEADING)?.push({ test: was.name, baseline: was.state, run: undefined });
  }
  return [
    unrunInBaseline === 0
      ? 'Comparison with the baseline report:'
      : `Comparison with the baseline report, which is incomplete: ${String(unrunInBaseline)} of its tests did not run, and are inconclusive where this run has them:`,
    ...[...grouped].flatMap(([group, changes]) => changeLines(group, changes.sort(byName))),
  ];
}

type Outcome = { readonly status: number; readonly lines: readonly string[] };

type Tally = Record<Exclude<TestState, 'not run'> | 'notRun', number>;

function tally(specs: readonly ReportSpec[]): Tally {
  const counts: Tally = { passed: 0, failed: 0, flaky: 0, skipped: 0, notRun: 0 };
  for (const test of specs.flatMap((spec) => spec.tests)) {
    const state = stateOfStatus(test);
    counts[state === 'not run' ? 'notRun' : state] += 1;
  }
  return counts;
}

function judgeReport(
  group: Group,
  selected: readonly string[],
  specDirectory: string,
  report: LivenessReport,
  exitStatus: number,
): Outcome {
  const specs = specsIn(report.suites);
  const executed = new Set(
    specs.map((spec) => path.relative(specDirectory, path.resolve(report.config.rootDir, spec.file))),
  );
  const wanted = new Set(selected.map((file) => path.relative(SPEC_ROOT, file)));
  const counts = tally(specs);
  const lines = [
    `${LABEL[group]}: ${String(counts.passed)} passed, ${String(counts.failed)} failed, ` +
      `${String(counts.flaky)} flaky, ${String(counts.skipped)} skipped, ${String(counts.notRun)} not run, ` +
      `from ${String(executed.size)} of ${String(wanted.size)} selected spec files.`,
  ];

  const problems = [
    ...report.errors.map((error) => `Playwright reported an error outside any test: ${error.message.split('\n')[0] ?? ''}`),
    ...[...wanted].filter((file) => !executed.has(file)).map((file) => `selected but never run: ${SPEC_ROOT}${file}`),
    ...[...executed].filter((file) => !wanted.has(file)).map((file) => `run but never selected: ${SPEC_ROOT}${file}`),
    ...(counts.notRun === 0 ? [] : [`${String(counts.notRun)} tests never ran or were interrupted when the run stopped`]),
  ];
  if (problems.length > 0) {
    const unrun = [...testStatesIn(report.suites).values()]
      .filter(({ state }) => state === 'not run')
      .map(({ name }) => name)
      .sort();
    return {
      status: exitStatus === 0 ? 1 : exitStatus,
      lines: [
        ...lines,
        `${LABEL[group]} are incomplete:`,
        ...problems.map((problem) => `  ${problem}`),
        ...(unrun.length === 0 ? [] : [`Not run tests (${String(unrun.length)}):`, ...unrun.map((name) => `  ${name}`)]),
      ],
    };
  }
  if (exitStatus !== 0 && counts.failed === 0) {
    return {
      status: exitStatus,
      lines: [...lines, `${LABEL[group]} are incomplete: Playwright exited with status ${String(exitStatus)} and no test failed.`],
    };
  }
  return { status: exitStatus, lines };
}

type RunOptions = {
  readonly cwd: string;
  readonly group: Group;
  readonly baseRef: string;
  readonly config?: string | undefined;
  readonly baseline?: string | undefined;
  readonly shard?: Shard | undefined;
  readonly blobs?: string | undefined;
};

const BLOB_DIRECTORY = 'blob-report';

const exitWith = (status: number | null): number => (status === null || status === 0 ? 1 : status);

type Merge =
  | { readonly ok: true; readonly report: LivenessReport; readonly unreadable: readonly string[] }
  | { readonly ok: false; readonly problem: string };

type MergeTarget = {
  readonly cwd: string;
  readonly config: string | undefined;
  readonly reportDirectory: string;
  readonly reportFile: string;
};

const mergeReports = (
  { cwd, config, reportDirectory, reportFile }: MergeTarget,
  directory: string,
  reporter: string,
): { readonly ok: boolean; readonly reason: string } => {
  rmSync(reportFile, { force: true });
  const merged = spawnSync(
    bin('playwright'),
    ['merge-reports', '--reporter', reporter, ...(config === undefined ? [] : ['--config', config]), directory],
    {
      cwd,
      encoding: 'utf8',
      shell: false,
      env: {
        ...process.env,
        E2E_LIVENESS: undefined,
        E2E_ADVISORY: '1',
        E2E_ADVISORY_SHARD: undefined,
        PLAYWRIGHT_HTML_OUTPUT_DIR: reportDirectory,
        PLAYWRIGHT_HTML_OPEN: 'never',
        PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile,
      },
    },
  );
  const reason = `${merged.stderr}${merged.error?.message ?? ''}`.trim().split('\n')[0] ?? '';
  return {
    ok: merged.status === 0 && (reporter === 'null' || existsSync(reportFile)),
    reason: `exit status ${String(merged.status)}${reason === '' ? '' : `: ${reason}`}`,
  };
};

function mergeBlobs(target: MergeTarget, blobs: string): Merge {
  const { cwd, reportDirectory, reportFile } = target;
  const archives = existsSync(blobs) ? readdirSync(blobs).filter((entry) => entry.endsWith('.zip')).sort() : [];
  if (archives.length === 0) {
    return { ok: false, problem: `${path.relative(cwd, blobs) || '.'} holds no blob report.` };
  }
  rmSync(reportDirectory, { recursive: true, force: true });
  mkdirSync(path.dirname(reportFile), { recursive: true });

  const scratch = mkdtempSync(path.join(tmpdir(), 'advisory-blobs-'));
  try {
    const unreadable: string[] = [];
    let from = blobs;
    if (!mergeReports(target, blobs, 'html,json').ok) {
      from = path.join(scratch, 'readable');
      mkdirSync(from);
      for (const archive of archives) {
        const alone = path.join(scratch, 'alone');
        rmSync(alone, { recursive: true, force: true });
        mkdirSync(alone);
        copyFileSync(path.join(blobs, archive), path.join(alone, archive));
        if (mergeReports(target, alone, 'null').ok) copyFileSync(path.join(blobs, archive), path.join(from, archive));
        else unreadable.push(archive);
      }
      if (unreadable.length === archives.length) {
        return { ok: false, problem: `no blob report can be read: ${unreadable.join(', ')}.` };
      }
      const rest = mergeReports(target, from, 'html,json');
      if (!rest.ok) return { ok: false, problem: `the readable blob reports could not be merged (${rest.reason}).` };
    }
    try {
      return { ok: true, report: JSON.parse(readFileSync(reportFile, 'utf8')) as LivenessReport, unreadable };
    } catch (error) {
      return { ok: false, problem: `the merged JSON report cannot be read: ${error instanceof Error ? error.message : String(error)}` };
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const exitStatusOf = (report: LivenessReport): number =>
  tally(specsIn(report.suites)).failed > 0 || report.errors.length > 0 ? 1 : 0;

export async function runAdvisoryGroup({ cwd, group, baseRef, config, baseline, shard, blobs }: RunOptions): Promise<Outcome> {
  if ((shard !== undefined || blobs !== undefined) && group !== 'existing') {
    return { status: 2, lines: [`${LABEL[group]} are not sharded: --shard and --blobs apply to the existing group only.`] };
  }
  if (shard !== undefined && blobs !== undefined) {
    return { status: 2, lines: ['--shard and --blobs cannot be combined: a run is a shard or an aggregate.'] };
  }

  const comparison = compareWithBase(cwd, baseRef);
  if (!comparison.ok) {
    return { status: 2, lines: [`${LABEL[group]} were not run: the comparison failed.`, comparison.problem] };
  }
  const selected = comparison.classification[group];
  const header = describeComparison(group, baseRef, comparison);

  if (selected.length === 0) {
    return {
      status: 0,
      lines: [header, `No ${LABEL[group].toLowerCase()} to run, so Playwright was not started. Skipped.`],
    };
  }

  const outputDirectory = path.join(cwd, 'test-results', `advisory-${group}`);
  const reportDirectory = path.join(cwd, 'playwright-report', `advisory-${group}`);
  const reportFile = path.join(outputDirectory, 'report.json');

  if (blobs !== undefined) {
    const merge = mergeBlobs({ cwd, config, reportDirectory, reportFile }, path.resolve(cwd, blobs));
    if (!merge.ok) {
      return { status: 1, lines: [header, `${LABEL[group]} are incomplete: ${merge.problem}`] };
    }
    const outcome = judgeReport(group, selected, path.join(cwd, SPEC_ROOT), merge.report, exitStatusOf(merge.report));
    const failures = [...testStatesIn(merge.report.suites).values()]
      .filter(({ state }) => state === 'failed')
      .map(({ name }) => name)
      .sort();
    const damaged = merge.unreadable.length === 0
      ? []
      : [`${LABEL[group]} are incomplete: unreadable blob report: ${merge.unreadable.join(', ')}`];
    return {
      status: damaged.length > 0 ? Math.max(outcome.status, 1) : outcome.status,
      lines: [
        header,
        ...outcome.lines,
        ...(failures.length === 0 ? [] : [`Failed tests (${String(failures.length)}):`, ...failures.map((name) => `  ${name}`)]),
        ...damaged,
        `HTML report: ${path.relative(cwd, reportDirectory)}`,
        `JSON report: ${path.relative(cwd, reportFile)}`,
      ],
    };
  }

  const missing = selected.filter((file) => !existsSync(path.join(cwd, file)));
  if (missing.length > 0) {
    return {
      status: 2,
      lines: [
        header,
        `${LABEL[group]} were not run: the working tree lacks files HEAD has, so the selection is unusable.`,
        ...missing.map((file) => `  ${file}`),
      ],
    };
  }

  const listDirectory = mkdtempSync(path.join(tmpdir(), `advisory-${group}-`));
  const listFile = path.join(listDirectory, 'specs.txt');
  writeFileSync(listFile, selected.map((file) => `${path.relative(SPEC_ROOT, file)}\n`).join(''));

  console.log(header);

  const blobDirectory = path.join(cwd, BLOB_DIRECTORY);

  const run = await runPlaywright({
    cwd,
    args: [
      '--test-list',
      listFile,
      '--output',
      outputDirectory,
      ...(config === undefined ? [] : ['--config', config]),
      ...(shard === undefined ? [] : ['--shard', `${String(shard.index)}/${String(shard.total)}`]),
    ],
    env: {
      E2E_LIVENESS: undefined,
      E2E_ADVISORY: '1',
      E2E_ADVISORY_SHARD: shard === undefined ? undefined : '1',
      PLAYWRIGHT_HTML_OUTPUT_DIR: reportDirectory,
      PLAYWRIGHT_BLOB_OUTPUT_DIR: blobDirectory,
    },
    reportFile,
  }).finally(() => {
    rmSync(listDirectory, { recursive: true, force: true });
  });

  if (shard !== undefined) {
    return {
      status: run.exitStatus ?? 1,
      lines: [`Shard ${String(shard.index)}/${String(shard.total)} of the ${LABEL[group].toLowerCase()} ran. Blob report: ${path.relative(cwd, blobDirectory)}. Nothing is judged here.`],
    };
  }

  if (run.report === undefined || run.exitStatus === null) {
    return { status: exitWith(run.exitStatus), lines: [`${LABEL[group]} are incomplete: ${noReport(run)}`] };
  }

  const outcome = judgeReport(group, selected, path.join(cwd, SPEC_ROOT), run.report, run.exitStatus);
  return {
    status: outcome.status,
    lines: [
      ...outcome.lines,
      ...(baseline === undefined ? [] : compareWithBaseline(path.resolve(cwd, baseline), run.report)),
      `HTML report: ${path.relative(cwd, reportDirectory)}`,
      `Traces of failed tests and the JSON report: ${path.relative(cwd, outputDirectory)}`,
    ],
  };
}

const isGroup = (value: string | undefined): value is Group =>
  GROUPS.some((group) => group === value);

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      base: { type: 'string', default: DEFAULT_BASE },
      config: { type: 'string' },
      baseline: { type: 'string' },
      shard: { type: 'string' },
      blobs: { type: 'string' },
    },
  });
  const [group] = positionals;
  if (positionals.length !== 1 || !isGroup(group)) {
    console.error(`Usage: run-advisory-specs.ts <${GROUPS.join('|')}> [--base <ref>] [--config <file>] [--baseline <report.json>] [--shard <n/N> | --blobs <directory>]`);
    process.exit(2);
  }

  let shard: Shard | undefined;
  try {
    shard = values.shard === undefined ? undefined : parseShard(values.shard);
  } catch {
    console.error(`--shard must be n/N with 1 <= n <= N, got "${values.shard ?? ''}".`);
    process.exit(2);
  }

  const outcome = await runAdvisoryGroup({
    cwd: process.cwd(),
    group,
    baseRef: values.base,
    config: values.config,
    baseline: values.baseline,
    shard,
    blobs: values.blobs,
  });
  (outcome.status === 0 ? console.log : console.error)(outcome.lines.join('\n'));
  if (shard !== undefined) process.exit(outcome.status);
  const markdown = `### ${LABEL[group]}\n\n\`\`\`text\n${outcome.lines.join('\n')}\n\`\`\`\n`;
  appendToSummaries(markdown);
  process.exit(outcome.status);
}
