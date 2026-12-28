import { isRecord } from './read-json-records.ts';

export type Thresholds = { readonly high: number; readonly low: number; readonly break: number };

export type ShardInput = {
  readonly shard: number;
  readonly manifest: string | undefined;
  readonly report: string | undefined;
};

type ReportMutant = {
  readonly id: string;
  readonly status: string;
  readonly killedBy?: readonly string[];
  readonly coveredBy?: readonly string[];
};
type ReportFile = { readonly mutants: readonly ReportMutant[] };
type ReportTest = { readonly id: string; readonly name: string };
type ReportTestFile = { readonly tests: readonly ReportTest[] };

export type MergedReport = {
  readonly files: Readonly<Record<string, ReportFile>>;
  readonly testFiles: Readonly<Record<string, ReportTestFile>>;
  readonly thresholds: Thresholds;
};

export type Merge =
  | { readonly ok: true; readonly report: MergedReport }
  | { readonly ok: false; readonly reason: string };

export function splitFiles(files: readonly string[], shards: number): readonly (readonly string[])[] {
  const sorted = [...files].sort();
  return Array.from({ length: shards }, (_, shard) => sorted.filter((_file, at) => at % shards === shard));
}

const parseRecord = (text: string | undefined): Record<string, unknown> | undefined => {
  if (text === undefined) return undefined;
  try {
    const json: unknown = JSON.parse(text);
    return isRecord(json) ? json : undefined;
  } catch {
    return undefined;
  }
};

const givenFiles = ({ manifest }: ShardInput): readonly string[] | undefined => {
  const files = parseRecord(manifest)?.['files'];
  return Array.isArray(files) && files.every((file) => typeof file === 'string') ? files : undefined;
};

const isMutant = (value: unknown): boolean =>
  isRecord(value) && typeof value['id'] === 'string' && typeof value['status'] === 'string' && value['status'] !== 'Pending';

const holdsList = (value: unknown, key: string, isItem: (item: unknown) => boolean): boolean => {
  const list = isRecord(value) ? value[key] : undefined;
  return Array.isArray(list) && list.every(isItem);
};

const isTest = (value: unknown): boolean =>
  isRecord(value) && typeof value['id'] === 'string' && typeof value['name'] === 'string';

type ShardReport = Omit<MergedReport, 'thresholds'>;

const parseReport = (text: string): ShardReport | undefined => {
  const json = parseRecord(text);
  const files = json?.['files'];
  if (!isRecord(files) || !Object.values(files).every((file) => holdsList(file, 'mutants', isMutant))) return undefined;
  const testFiles = json?.['testFiles'] ?? {};
  if (!isRecord(testFiles) || !Object.values(testFiles).every((file) => holdsList(file, 'tests', isTest))) {
    return undefined;
  }
  return { ...json, files, testFiles } as unknown as ShardReport;
};

const assignmentProblem = (files: readonly string[], given: readonly string[]): string | undefined => {
  const times = new Map<string, number>();
  for (const file of given) times.set(file, (times.get(file) ?? 0) + 1);
  const unassigned = files.find((file) => !times.has(file));
  if (unassigned !== undefined) return `${unassigned} was given to no shard`;
  const repeated = [...times].find(([, count]) => count > 1);
  return repeated === undefined ? undefined : `${repeated[0]} was given to more than one shard`;
};

const prefixed = (shard: number, id: string): string => `${String(shard)}-${id}`;

const prefixMutant = (shard: number, mutant: ReportMutant): ReportMutant => ({
  ...mutant,
  id: prefixed(shard, mutant.id),
  ...(mutant.killedBy === undefined ? {} : { killedBy: mutant.killedBy.map((id) => prefixed(shard, id)) }),
  ...(mutant.coveredBy === undefined ? {} : { coveredBy: mutant.coveredBy.map((id) => prefixed(shard, id)) }),
});

export function mergeShards(input: {
  readonly files: readonly string[];
  readonly inputs: readonly ShardInput[];
  readonly thresholds: Thresholds;
}): Merge {
  const shards: { readonly shard: number; readonly given: readonly string[]; readonly report: ShardReport }[] = [];
  for (const read of input.inputs) {
    const name = `shard ${String(read.shard)}`;
    const given = givenFiles(read);
    if (given === undefined) return { ok: false, reason: `${name} has no readable list of files` };
    if (read.report === undefined) return { ok: false, reason: `the report of ${name} is missing` };
    const report = parseReport(read.report);
    if (report === undefined) return { ok: false, reason: `the report of ${name} is unreadable` };
    shards.push({ shard: read.shard, given, report });
  }

  const problem = assignmentProblem(
    input.files,
    shards.flatMap(({ given }) => given),
  );
  if (problem !== undefined) return { ok: false, reason: problem };

  const files: Record<string, ReportFile> = {};
  const testFiles: Record<string, ReportTestFile> = {};
  for (const { shard, given, report } of shards) {
    for (const [name, file] of Object.entries(report.files)) {
      if (!given.includes(name)) {
        return { ok: false, reason: `the report of shard ${String(shard)} holds ${name}, which it was not given` };
      }
      files[name] = { ...file, mutants: file.mutants.map((mutant) => prefixMutant(shard, mutant)) };
    }
    for (const [name, file] of Object.entries(report.testFiles)) {
      const tests = file.tests.map((test) => ({ ...test, id: prefixed(shard, test.id) }));
      testFiles[name] = { ...file, tests: [...(testFiles[name]?.tests ?? []), ...tests] };
    }
  }
  return { ok: true, report: { ...shards[0]?.report, files, testFiles, thresholds: input.thresholds } };
}

export type Floor = {
  readonly passed: boolean;
  readonly score: number;
  readonly detected: number;
  readonly valid: number;
};

export function judgeFloor(report: Pick<MergedReport, 'files'>, breakThreshold: number): Floor {
  const statuses = Object.values(report.files).flatMap(({ mutants }) => mutants.map(({ status }) => status));
  const of = (...counted: readonly string[]): number => statuses.filter((status) => counted.includes(status)).length;
  const detected = of('Killed', 'Timeout');
  const valid = detected + of('Survived', 'NoCoverage');
  const score = (detected / valid) * 100;
  return { passed: !(score < breakThreshold), score, detected, valid };
}

export type ShardTimes = {
  readonly shards: readonly { readonly shard: number; readonly seconds: number | undefined }[];
  readonly startedAt: number | undefined;
};

const numberIn = (input: ShardInput, key: string): number | undefined => {
  const value = parseRecord(input.manifest)?.[key];
  return typeof value === 'number' ? value : undefined;
};

export function shardTimes(inputs: readonly ShardInput[]): ShardTimes {
  const starts = inputs.flatMap((input) => numberIn(input, 'startedAt') ?? []);
  return {
    shards: inputs.map((input) => ({ shard: input.shard, seconds: numberIn(input, 'seconds') })),
    startedAt: starts.length === 0 ? undefined : Math.min(...starts),
  };
}

const duration = (seconds: number): string => `${String(Math.floor(seconds / 60))}m ${String(Math.round(seconds % 60))}s`;

export function renderShardTimes({ shards }: ShardTimes): string {
  const slowest = Math.max(...shards.flatMap(({ seconds }) => seconds ?? []));
  return [
    '## Mutation shards',
    '',
    '| Shard | Stryker time |',
    '| --- | ---: |',
    ...shards.map(({ shard, seconds }) => {
      if (seconds === undefined) return `| ${String(shard)} | unknown |`;
      return `| ${String(shard)} | ${duration(seconds)}${seconds === slowest ? ', **slowest**' : ''} |`;
    }),
    '',
    '',
  ].join('\n');
}
