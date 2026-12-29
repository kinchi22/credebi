import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { appendToSummaries } from './advisory-summary.ts';
import { bin } from './run-command.ts';
import { type LivenessReport, type ReportSpec, type ReportSuite, specsIn } from './verify-e2e-liveness.ts';

const SLOWEST_FILES = 10;

const SHARD_OF_BLOB = /-(\d+)\.zip$/;

export type ShardReport = { readonly shard: number; readonly suites: readonly ReportSuite[] };

type Total = { readonly tests: number; readonly milliseconds: number };

const totalOf = (specs: readonly ReportSpec[]): Total => {
  const tests = specs.flatMap((spec) => spec.tests);
  return {
    tests: tests.length,
    milliseconds: tests
      .flatMap((test) => test.results)
      .reduce((sum, result) => sum + (result.duration ?? 0), 0),
  };
};

const row = (label: string, { tests, milliseconds }: Total): string =>
  `| ${label} | ${String(tests)} | ${(milliseconds / 1000).toFixed(1)} s |`;

const table = (heading: string, rows: readonly string[]): readonly string[] => [
  `| ${heading} | Tests | Test time |`,
  '| --- | --- | --- |',
  ...rows,
  '',
];

const shardTable = (shards: readonly ShardReport[]): readonly string[] => {
  const totals = shards
    .map(({ shard, suites }) => ({ shard, total: totalOf(specsIn(suites)) }))
    .sort((a, b) => a.shard - b.shard);
  const slowest = Math.max(...totals.map(({ total }) => total.milliseconds));
  return table(
    'Shard',
    totals.map(({ shard, total }) =>
      row(`${String(shard)}${total.milliseconds === slowest ? ' (slowest)' : ''}`, total),
    ),
  );
};

const fileTable = (shards: readonly ShardReport[]): readonly string[] => {
  const byFile = new Map<string, ReportSpec[]>();
  for (const spec of shards.flatMap(({ suites }) => specsIn(suites))) {
    byFile.set(spec.file, [...(byFile.get(spec.file) ?? []), spec]);
  }
  return table(
    'Spec file',
    [...byFile]
      .map(([file, specs]) => ({ file, total: totalOf(specs) }))
      .sort((a, b) => b.total.milliseconds - a.total.milliseconds || a.file.localeCompare(b.file))
      .slice(0, SLOWEST_FILES)
      .map(({ file, total }) => row(`\`${file}\``, total)),
  );
};

export function summarizeTestTime(shards: readonly ShardReport[]): string {
  const body = shards.length === 0 ? ['No shard reported.', ''] : [...shardTable(shards), ...fileTable(shards)];
  return ['### E2E test time', '', ...body].join('\n');
}

const reportOfBlob = (blob: string): LivenessReport | undefined => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'e2e-time-'));
  try {
    const reportFile = path.join(scratch, 'report.json');
    const alone = mkdtempSync(path.join(scratch, 'blob-'));
    copyFileSync(blob, path.join(alone, path.basename(blob)));
    const merged = spawnSync(bin('playwright'), ['merge-reports', '--reporter', 'json', alone], {
      stdio: 'ignore',
      env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
    });
    return merged.status === 0 ? (JSON.parse(readFileSync(reportFile, 'utf8')) as LivenessReport) : undefined;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

function summarizeBlobs(directory: string): string {
  const archives = existsSync(directory) ? readdirSync(directory).filter((entry) => entry.endsWith('.zip')).sort() : [];
  const shards: ShardReport[] = [];
  const unreadable: string[] = [];
  for (const archive of archives) {
    const shard = SHARD_OF_BLOB.exec(archive)?.[1];
    const report = shard === undefined ? undefined : reportOfBlob(path.join(directory, archive));
    if (report === undefined) unreadable.push(archive);
    else shards.push({ shard: Number(shard), suites: report.suites });
  }
  const damaged = unreadable.length === 0 ? '' : `Unreadable blob report: ${unreadable.join(', ')}\n`;
  return `${summarizeTestTime(shards)}\n${damaged}`;
}

if (import.meta.main) {
  const [directory] = process.argv.slice(2);
  if (directory === undefined) {
    console.error('Usage: e2e-time-summary.ts <blob report directory>');
    process.exit(2);
  }
  const summary = summarizeBlobs(directory);
  console.log(summary);
  appendToSummaries(summary);
}
