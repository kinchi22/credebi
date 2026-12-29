import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { appendToSummaries } from './advisory-summary.ts';
import { blobArchives, mergeBlobs } from './blob-reports.ts';
import { type ReportSpec, type ReportSuite, specsIn } from './verify-e2e-liveness.ts';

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

const row = (label: string, { tests, milliseconds }: Total, mark = ''): string =>
  `| ${label} | ${String(tests)} | ${(milliseconds / 1000).toFixed(1)} s${mark} |`;

const table = (heading: string, rows: readonly string[]): readonly string[] => [
  `| ${heading} | Tests | Test time |`,
  '| --- | ---: | ---: |',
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
      row(String(shard), total, total.milliseconds === slowest ? ', **slowest**' : ''),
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

type Read = { readonly suites: readonly ReportSuite[] } | { readonly reason: string };

const readBlob = (blob: string): Read => {
  const scratch = mkdtempSync(path.join(tmpdir(), 'e2e-time-'));
  try {
    const alone = path.join(scratch, 'blob');
    mkdirSync(alone);
    copyFileSync(blob, path.join(alone, path.basename(blob)));
    const merge = mergeBlobs(
      { cwd: process.cwd(), reporter: 'json', env: process.env, reportFile: path.join(scratch, 'report.json') },
      alone,
    );
    if (merge.ok) return { suites: merge.report.suites };
    return { reason: merge.unreadable[0]?.reason ?? merge.problem };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

function summarizeBlobs(directory: string): string {
  const shards: ShardReport[] = [];
  const leftOut: string[] = [];
  for (const archive of blobArchives(directory)) {
    const shard = SHARD_OF_BLOB.exec(archive)?.[1];
    if (shard === undefined) {
      leftOut.push(`Blob report left out: ${archive} (its name carries no shard number)`);
      continue;
    }
    const read = readBlob(path.join(directory, archive));
    if ('reason' in read) leftOut.push(`Unreadable blob report: ${archive} (${read.reason})`);
    else shards.push({ shard: Number(shard), suites: read.suites });
  }
  return [summarizeTestTime(shards), ...leftOut, ''].join('\n');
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
