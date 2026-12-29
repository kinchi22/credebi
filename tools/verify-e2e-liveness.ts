import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { parsePositiveInteger, positiveIntegerFromEnv } from './positive-integer-env.ts';
import { bin } from './run-command.ts';
import { isRecord } from './read-json-records.ts';

export type ReportError = {
  readonly message: string;
  readonly location?: { readonly file: string; readonly line: number };
};

export type ReportResult = { readonly status: string; readonly errors: readonly ReportError[]; readonly duration?: number };

export type ReportSpec = {
  readonly title: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
  readonly tests: readonly { readonly projectName?: string; readonly status: string; readonly expectedStatus?: string; readonly annotations?: readonly { readonly type: string }[]; readonly results: readonly ReportResult[] }[];
};

export type ReportSuite = { readonly title?: string; readonly specs: readonly ReportSpec[]; readonly suites?: readonly ReportSuite[] };

export type LivenessReport = {
  readonly config: { readonly rootDir: string; readonly workers?: number };
  readonly errors: readonly { readonly message: string }[];
  readonly suites: readonly ReportSuite[];
};

export type LivenessRun = {
  readonly problems: readonly string[];
  readonly report: LivenessReport | undefined;
};

const DEFAULT_LIVENESS_WORKERS = 4;

export const livenessWorkers = (env: NodeJS.ProcessEnv): number =>
  positiveIntegerFromEnv(env, 'E2E_LIVENESS_WORKERS') ?? DEFAULT_LIVENESS_WORKERS;

export type ShardEvidence = {
  readonly requests: number;
  readonly report: LivenessReport | null;
};

export type Shard = { readonly index: number; readonly total: number };

export type ShardOptions = {
  readonly shard?: Shard;
  readonly evidenceFile?: string;
};

export const parseShard = (value: string): Shard => {
  const [index, total, ...rest] = value.split('/');
  const parsedIndex = parsePositiveInteger(index ?? '');
  const parsedTotal = parsePositiveInteger(total ?? '');
  if (parsedIndex === undefined || parsedTotal === undefined || rest.length > 0 || parsedIndex > parsedTotal) {
    throw new Error(`E2E_LIVENESS_SHARD must be i/N with 1 <= i <= N, got "${value}".`);
  }
  return { index: parsedIndex, total: parsedTotal };
};

export const shardOptionsFromEnv = (env: NodeJS.ProcessEnv): ShardOptions => {
  const shard = env['E2E_LIVENESS_SHARD'];
  const evidenceFile = env['E2E_LIVENESS_EVIDENCE'];
  return {
    ...(shard === undefined || shard === '' ? {} : { shard: parseShard(shard) }),
    ...(evidenceFile === undefined || evidenceFile === '' ? {} : { evidenceFile }),
  };
};

const firstLine = (message: string): string =>
  stripVTControlCharacters(message).split('\n')[0] ?? '';

export const specsIn = (suites: readonly ReportSuite[]): readonly ReportSpec[] =>
  suites.flatMap((suite) => [...suite.specs, ...specsIn(suite.suites ?? [])]);

export type TestDifference = { readonly identity: string; readonly count: number };

export type TestComparison = {
  readonly missing: readonly TestDifference[];
  readonly extra: readonly TestDifference[];
};

export type ReportedTest = {
  readonly spec: ReportSpec;
  readonly test: ReportSpec['tests'][number];
  readonly titlePath: readonly string[];
  readonly describePath: readonly string[];
};

export const testsIn = (
  suites: readonly ReportSuite[],
  titlePath: readonly string[] = [],
  describePath: readonly string[] = [],
  nested = false,
): readonly ReportedTest[] =>
  suites.flatMap((suite) => {
    const here = suite.title === undefined ? titlePath : [...titlePath, suite.title];
    const describes = nested && suite.title !== undefined ? [...describePath, suite.title] : describePath;
    return [
      ...suite.specs.flatMap((spec) =>
        spec.tests.map((test) => ({ spec, test, titlePath: here, describePath: describes })),
      ),
      ...testsIn(suite.suites ?? [], here, describes, true),
    ];
  });

const testIdentities = (suites: readonly ReportSuite[]): readonly string[] =>
  testsIn(suites).map(({ spec, test, titlePath }) =>
    JSON.stringify([
      spec.file,
      spec.line,
      spec.column,
      [...titlePath, spec.title],
      test.projectName ?? null,
    ]),
  );

const countIdentities = (suites: readonly ReportSuite[]): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();
  for (const identity of testIdentities(suites)) {
    counts.set(identity, (counts.get(identity) ?? 0) + 1);
  }
  return counts;
};

const surplus = (
  from: ReadonlyMap<string, number>,
  against: ReadonlyMap<string, number>,
): readonly TestDifference[] =>
  [...from]
    .map(([identity, count]) => ({ identity, count: count - (against.get(identity) ?? 0) }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => a.identity.localeCompare(b.identity));

export function compareTests(
  collected: readonly ReportSuite[],
  executed: readonly ReportSuite[],
): TestComparison {
  const wanted = countIdentities(collected);
  const ran = countIdentities(executed);
  return { missing: surplus(wanted, ran), extra: surplus(ran, wanted) };
}

export function findLivenessProblems(report: LivenessReport, requests: number): readonly string[] {
  const problems: string[] = [];

  if (report.errors.length > 0) {
    problems.push(
      'Playwright reported an error outside any spec:',
      ...report.errors.map((error) => `  ${firstLine(error.message)}`),
    );
  }

  const specs = specsIn(report.suites);
  if (specs.length === 0) {
    problems.push('no specs ran, so none was shown to fail. Check testDir in playwright.config.ts.');
  }

  const inSpecDirectory = ({ location }: ReportError): boolean => {
    if (location === undefined) return false;
    const relative = path.relative(report.config.rootDir, location.file);
    return !relative.startsWith('..') && !path.isAbsolute(relative);
  };

  for (const spec of specs) {
    const name = `${spec.file}:${String(spec.line)} ${spec.title}`;

    for (const test of spec.tests) {
      if (test.status === 'skipped') {
        problems.push(`was skipped, so it asserts nothing: ${name}`);
        continue;
      }
      if (test.status !== 'unexpected') {
        problems.push(`passed against an empty page, so it asserts nothing the app provides: ${name}`);
        continue;
      }
      const outside = test.results.find((result) => !result.errors.some(inSpecDirectory));
      if (outside !== undefined) {
        problems.push(
          `failed outside the spec, so its own assertions never ran: ${name}`,
          ...outside.errors.slice(0, 1).map((error) => `  ${firstLine(error.message)}`),
        );
      }
    }
  }

  if (requests === 0) {
    problems.push('the empty page was never requested, so the specs did not run against it.');
  }

  return problems;
}

export type EvidenceFile = {
  readonly name: string;
  readonly content: string | undefined;
};

export const isWellFormedSuite = (value: unknown): value is ReportSuite =>
  isRecord(value) &&
  (value['title'] === undefined || typeof value['title'] === 'string') &&
  Array.isArray(value['specs']) &&
  value['specs'].every(
    (spec) =>
      isRecord(spec) &&
      typeof spec['title'] === 'string' &&
      typeof spec['file'] === 'string' &&
      Array.isArray(spec['tests']) &&
      spec['tests'].every(
        (test) =>
          isRecord(test) &&
          typeof test['status'] === 'string' &&
          (test['projectName'] === undefined || typeof test['projectName'] === 'string'),
      ),
  ) &&
  (value['suites'] === undefined || (Array.isArray(value['suites']) && value['suites'].every(isWellFormedSuite)));

const isReportError = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value['message'] === 'string' &&
  (value['location'] === undefined ||
    (isRecord(value['location']) &&
      typeof value['location']['file'] === 'string' &&
      typeof value['location']['line'] === 'number'));

const isJudgeableReport = (value: unknown): value is LivenessReport =>
  isRecord(value) &&
  isRecord(value['config']) &&
  typeof value['config']['rootDir'] === 'string' &&
  Array.isArray(value['errors']) &&
  value['errors'].every(isReportError) &&
  Array.isArray(value['suites']) &&
  value['suites'].every(isWellFormedSuite) &&
  testsIn(value['suites'] as readonly ReportSuite[]).every(
    ({ spec, test }) =>
      typeof spec.line === 'number' &&
      typeof spec.column === 'number' &&
      Array.isArray(test.results) &&
      test.results.every(
        (result) =>
          isRecord(result) &&
          typeof result['status'] === 'string' &&
          Array.isArray(result['errors']) &&
          result['errors'].every(isReportError),
      ),
  );

const parseEvidence = (content: string): ShardEvidence | undefined => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const requests = parsed['requests'];
  if (typeof requests !== 'number' || !Number.isInteger(requests) || requests < 0) return undefined;
  const report = parsed['report'];
  if (report === null) return { requests, report: null };
  return isJudgeableReport(report) ? { requests, report } : undefined;
};

const describeDifferences = (label: string, differences: readonly TestDifference[]): readonly string[] =>
  differences.map(({ identity, count }) => `${label} (${String(count)}): ${identity}`);

export function findUnionProblems(
  inventory: readonly ReportSuite[],
  evidence: readonly EvidenceFile[],
  shards: number,
): readonly string[] {
  const problems: string[] = [];

  if (evidence.length !== shards) {
    problems.push(`expected evidence from ${String(shards)} shards, found ${String(evidence.length)}.`);
  }

  const union: ReportSuite[] = [];
  for (const { name, content } of evidence) {
    if (content === undefined) {
      problems.push(`${name}: evidence is missing or unreadable.`);
      continue;
    }
    const parsed = parseEvidence(content);
    if (parsed === undefined) {
      problems.push(`${name}: evidence is truncated or malformed.`);
      continue;
    }
    if (parsed.report === null) {
      problems.push(`${name}: the shard wrote no report.`);
      continue;
    }
    problems.push(
      ...findLivenessProblems(parsed.report, parsed.requests).map((problem) => `${name}: ${problem}`),
    );
    union.push(...parsed.report.suites);
  }

  const { missing, extra } = compareTests(inventory, union);
  problems.push(
    ...describeDifferences('collected but not run by any shard', missing),
    ...describeDifferences('run but not collected, or run by more than one shard', extra),
  );
  return problems;
}

export type PlaywrightRun = {
  readonly exitStatus: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly report: LivenessReport | undefined;
};

export type PlaywrightInvocation = {
  readonly cwd: string;
  readonly args: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly reportFile: string;
};

export const noReport = ({ exitStatus, signal }: PlaywrightRun): string =>
  signal === null
    ? `Playwright wrote no report (exit status ${String(exitStatus)}).`
    : `Playwright was stopped by ${signal} before it wrote a report.`;

export async function runPlaywright({
  cwd,
  args,
  env,
  reportFile,
}: PlaywrightInvocation): Promise<PlaywrightRun> {
  rmSync(reportFile, { force: true });
  const { exitStatus, signal } = await new Promise<Omit<PlaywrightRun, 'report'>>(
    (resolve, reject) => {
      const child = spawn(bin('playwright'), ['test', ...args], {
        cwd,
        stdio: 'inherit',
        env: { ...process.env, ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
      });
      const forward = (received: NodeJS.Signals): void => {
        child.kill(received);
      };
      process.on('SIGINT', forward).on('SIGTERM', forward);
      child.on('error', reject);
      child.on('close', (code, stopped) => {
        process.off('SIGINT', forward).off('SIGTERM', forward);
        resolve({ exitStatus: code, signal: stopped });
      });
    },
  );

  const report = existsSync(reportFile)
    ? (JSON.parse(readFileSync(reportFile, 'utf8')) as LivenessReport)
    : undefined;
  return { exitStatus, signal, report };
}

export async function runAgainstEmptyPage(
  repoRoot: string,
  configFile?: string,
  { shard, evidenceFile }: ShardOptions = {},
): Promise<LivenessRun> {
  const workers = livenessWorkers(process.env);
  let requests = 0;
  const server = createServer((request, response) => {
    requests += 1;
    response.writeHead(request.url === '/' ? 200 : 404, { 'content-type': 'text/html' }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;

  const directory = mkdtempSync(path.join(tmpdir(), 'e2e-liveness-'));
  let evidenceReport: LivenessReport | null = null;

  try {
    const run = await runPlaywright({
      cwd: repoRoot,
      args: [
        `--workers=${String(workers)}`,
        '--retries=0',
        '--forbid-only',
        '--reporter=json',
        ...(shard === undefined ? [] : [`--shard=${String(shard.index)}/${String(shard.total)}`]),
        ...(configFile === undefined ? [] : ['--config', configFile]),
      ],
      env: { E2E_LIVENESS: '1', E2E_BASE_URL: `http://127.0.0.1:${String(port)}` },
      reportFile: path.join(directory, 'report.json'),
    });
    const { report } = run;
    evidenceReport = report ?? null;

    if (report === undefined) {
      return { problems: [noReport(run)], report: undefined };
    }

    const problems = findLivenessProblems(report, requests);
    if (problems.length === 0) {
      console.log(
        `E2E gate is alive: all ${String(specsIn(report.suites).length)} specs failed against an empty page, each on a line of its own.`,
      );
    }
    return { problems, report };
  } finally {
    server.close();
    if (evidenceFile !== undefined) {
      mkdirSync(path.dirname(evidenceFile), { recursive: true });
      writeFileSync(evidenceFile, JSON.stringify({ requests, report: evidenceReport } satisfies ShardEvidence));
    }
    rmSync(directory, { recursive: true, force: true });
  }
}
