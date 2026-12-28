import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import stryker from '../stryker.config.ts';
import { inSurface, STRYKER_JSON } from './change-score.ts';
import { judgeFloor, mergeShards, renderShardTimes, shardTimes, splitFiles, type ShardInput } from './mutation-shards.ts';
import { parsePositiveInteger } from './positive-integer-env.ts';
import { git } from './run-advisory-specs.ts';

const SHARD_DIR = 'reports/mutation-shard';

const USAGE =
  'Usage: node tools/mutation-run.ts shard <i> <N> | merge <N> <directory> | floor';

const surfaceFiles = (): readonly string[] => {
  const listed = git(process.cwd(), ['ls-files', '-z']);
  if (!listed.ok) throw new Error(listed.problem);
  return listed.stdout.split('\0').filter((file) => file !== '' && inSurface(file, stryker.mutate));
};

const count = (text: string | undefined): number => {
  const value = parsePositiveInteger(text ?? '');
  if (value === undefined) throw new Error(USAGE);
  return value;
};

const appendTo = (variable: string, text: string): void => {
  const file = process.env[variable];
  if (file !== undefined && file !== '') appendFileSync(file, text);
};

function runShard(shard: number, shards: number): number {
  const files = splitFiles(surfaceFiles(), shards)[shard - 1];
  if (files === undefined) throw new Error(`shard ${String(shard)} is not one of ${String(shards)}`);
  const at = (suffix: string): string => `${SHARD_DIR}/shard-${String(shard)}${suffix}`;
  const startedAt = Math.floor(Date.now() / 1000);
  const writeManifest = (seconds?: number): void => {
    writeFileSync(at('.json'), `${JSON.stringify({ files, startedAt, seconds }, null, 2)}\n`);
  };

  mkdirSync(SHARD_DIR, { recursive: true });
  writeManifest();
  writeFileSync(
    at('.config.json'),
    JSON.stringify({
      ...stryker,
      mutate: files,
      htmlReporter: { fileName: at('.html') },
      jsonReporter: { fileName: at('.mutation.json') },
      thresholds: { high: stryker.thresholds.high, low: stryker.thresholds.low },
    }),
  );
  const { status } = spawnSync('pnpm', ['exec', 'stryker', 'run', at('.config.json')], { stdio: 'inherit' });
  writeManifest(Math.floor(Date.now() / 1000) - startedAt);
  return status ?? 1;
}

const readIfThere = (file: string): string | undefined =>
  existsSync(file) ? readFileSync(file, 'utf8') : undefined;

function runMerge(shards: number, directory: string): number {
  const inputs = Array.from({ length: shards }, (_, at): ShardInput => {
    const file = path.join(directory, `shard-${String(at + 1)}`);
    return { shard: at + 1, manifest: readIfThere(`${file}.json`), report: readIfThere(`${file}.mutation.json`) };
  });
  const times = shardTimes(inputs);
  appendTo('GITHUB_STEP_SUMMARY', renderShardTimes(times));
  console.log(renderShardTimes(times));
  if (times.startedAt !== undefined) appendTo('GITHUB_ENV', `MUTATION_STARTED_AT=${String(times.startedAt)}\n`);

  const merged = mergeShards({ files: surfaceFiles(), inputs, thresholds: stryker.thresholds });
  if (!merged.ok) {
    const line = `**Incomplete:** ${merged.reason}. The shard reports were not merged.`;
    appendTo('GITHUB_STEP_SUMMARY', `${line}\n\n`);
    console.error(line);
    return 1;
  }
  mkdirSync(path.dirname(STRYKER_JSON), { recursive: true });
  writeFileSync(STRYKER_JSON, JSON.stringify(merged.report));
  return 0;
}

function runFloor(): number {
  const text = readIfThere(STRYKER_JSON);
  if (text === undefined) {
    console.error(`There is no merged report at ${STRYKER_JSON}, so the floor cannot be judged.`);
    return 1;
  }
  const { passed, score, detected, valid } = judgeFloor(
    JSON.parse(text) as Parameters<typeof judgeFloor>[0],
    stryker.thresholds.break,
  );
  const line = `Mutation score ${score.toFixed(2)} (${String(detected)} of ${String(valid)} detected) ${passed ? 'meets' : 'is below'} the break threshold of ${String(stryker.thresholds.break)}.`;
  (passed ? console.log : console.error)(line);
  return passed ? 0 : 1;
}

const main = ([command, first, second]: readonly string[]): number => {
  if (command === 'shard') return runShard(count(first), count(second));
  if (command === 'merge' && second !== undefined) return runMerge(count(first), second);
  if (command === 'floor') return runFloor();
  console.error(USAGE);
  return 2;
};

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
