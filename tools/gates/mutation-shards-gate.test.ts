import { describe, expect, it } from 'vitest';
import {
  judgeFloor,
  mergeShards,
  renderShardTimes,
  shardTimes,
  splitFiles,
  type ShardInput,
} from '../mutation-shards';

describe('the split of the mutated files over the shards', () => {
  const files = ['b.ts', 'a.ts', 'e.ts', 'd.ts', 'c.ts'];

  it('deals the files, sorted by path, to the shards in turn', () => {
    expect(splitFiles(files, 2)).toEqual([
      ['a.ts', 'c.ts', 'e.ts'],
      ['b.ts', 'd.ts'],
    ]);
  });

  it('gives every file to exactly one shard', () => {
    expect(splitFiles(files, 4).flat().sort()).toEqual(['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts']);
  });

  it('answers the same whatever order the files arrive in', () => {
    expect(splitFiles([...files].reverse(), 4)).toEqual(splitFiles(files, 4));
  });
});

type Status = 'Killed' | 'Survived' | 'Timeout' | 'NoCoverage' | 'CompileError' | 'RuntimeError' | 'Ignored' | 'Pending';

const mutant = (id: string, status: Status, killedBy: readonly string[] = []) => ({
  id,
  status,
  killedBy,
  coveredBy: killedBy,
});

const strykerReport = (files: Record<string, readonly unknown[]>, testName: string) =>
  JSON.stringify({
    schemaVersion: '1.0',
    files: Object.fromEntries(
      Object.entries(files).map(([name, mutants]) => [name, { source: 'x', mutants }]),
    ),
    testFiles: { 'a.test.ts': { tests: [{ id: '0', name: testName }] } },
  });

const shard = (number: number, given: readonly string[], report: string | undefined, seconds = 60): ShardInput => ({
  shard: number,
  manifest: JSON.stringify({ files: given, startedAt: 1000 + number, seconds }),
  report,
});

const thresholds = { high: 95, low: 90, break: 90 };

const first = shard(1, ['a.ts', 'c.ts'], strykerReport({ 'a.ts': [mutant('0', 'Killed', ['0'])] }, 'kills in a'));
const second = shard(2, ['b.ts'], strykerReport({ 'b.ts': [mutant('0', 'Killed', ['0'])] }, 'kills in b'));
const surface = ['a.ts', 'b.ts', 'c.ts'];

const merge = (inputs: readonly ShardInput[], files: readonly string[] = surface) =>
  mergeShards({ files, inputs, thresholds });

const reasonOf = (inputs: readonly ShardInput[], files?: readonly string[]): string => {
  const merged = merge(inputs, files);
  return merged.ok ? 'merged' : merged.reason;
};

describe('the merge of the shard reports', () => {
  it('holds the files of every shard, with a file of no mutant left out', () => {
    const merged = merge([first, second]);

    expect(merged.ok && Object.keys(merged.report.files)).toEqual(['a.ts', 'b.ts']);
    expect(merged.ok && merged.report.thresholds).toEqual(thresholds);
  });

  it('keeps apart test ids that collide between shards, so each mutant names its own killer', () => {
    const merged = merge([first, second]);
    if (!merged.ok) throw new Error(merged.reason);
    const names = new Map(
      Object.values(merged.report.testFiles).flatMap(({ tests }) => tests.map((test) => [test.id, test.name])),
    );

    expect(names.size).toBe(2);
    expect(
      Object.entries(merged.report.files).map(([file, { mutants }]) => [
        file,
        mutants.flatMap(({ killedBy, coveredBy }) => [...(killedBy ?? []), ...(coveredBy ?? [])]).map((id) => names.get(id)),
      ]),
    ).toEqual([
      ['a.ts', ['kills in a', 'kills in a']],
      ['b.ts', ['kills in b', 'kills in b']],
    ]);
    expect(new Set(Object.values(merged.report.files).flatMap(({ mutants }) => mutants.map(({ id }) => id))).size).toBe(2);
  });

  it.each<[string, readonly ShardInput[], string]>([
    ['a shard that uploaded no list of files', [first, { ...second, manifest: undefined }], 'shard 2 has no readable list of files'],
    ['an unreadable list of files', [first, { ...second, manifest: '{' }], 'shard 2 has no readable list of files'],
    ['a list of files of another shape', [first, { ...second, manifest: '{"files":[1]}' }], 'shard 2 has no readable list of files'],
    ['a missing report', [first, { ...second, report: undefined }], 'the report of shard 2 is missing'],
    ['a report that is not JSON', [first, { ...second, report: '{' }], 'the report of shard 2 is unreadable'],
    ['a report with no files', [first, { ...second, report: '{}' }], 'the report of shard 2 is unreadable'],
    [
      'a report whose file holds no mutant list',
      [first, { ...second, report: '{"files":{"b.ts":{}}}' }],
      'the report of shard 2 is unreadable',
    ],
    [
      'a report with a mutant that never ran',
      [first, { ...second, report: strykerReport({ 'b.ts': [mutant('0', 'Pending')] }, 'x') }],
      'the report of shard 2 is unreadable',
    ],
  ])('is incomplete on %s', (_, inputs, reason) => {
    expect(reasonOf(inputs)).toBe(reason);
  });

  it('is incomplete when a file was given to no shard', () => {
    expect(reasonOf([first, second], [...surface, 'd.ts'])).toBe('d.ts was given to no shard');
  });

  it('is incomplete when a file was given to two shards', () => {
    expect(reasonOf([first, shard(2, ['b.ts', 'c.ts'], second.report)])).toBe('c.ts was given to more than one shard');
  });

  it('is incomplete when a report holds a file its shard was not given', () => {
    const strayed = shard(2, ['b.ts'], strykerReport({ 'a.ts': [] }, 'x'));

    expect(reasonOf([first, strayed])).toBe('the report of shard 2 holds a.ts, which it was not given');
  });
});

describe('the floor verdict on the merged report', () => {
  const of = (...statuses: readonly Status[]) => ({
    files: { 'a.ts': { mutants: statuses.map((status, at) => mutant(String(at), status)) } },
  });
  const many = (status: Status, count: number): readonly Status[] => Array.from({ length: count }, () => status);

  it('passes exactly at the threshold', () => {
    expect(judgeFloor(of(...many('Killed', 8), 'Timeout', 'Survived'), 90)).toEqual({
      passed: true,
      score: 90,
      detected: 9,
      valid: 10,
    });
  });

  it('fails just below the threshold', () => {
    expect(judgeFloor(of(...many('Killed', 899), ...many('Survived', 100), 'NoCoverage'), 90)).toMatchObject({
      passed: false,
      valid: 1000,
    });
  });

  it('leaves errors and ignored mutants out of the count', () => {
    expect(judgeFloor(of('Killed', 'CompileError', 'RuntimeError', 'Ignored'), 90)).toMatchObject({
      passed: true,
      score: 100,
      valid: 1,
    });
  });

  it('judges the whole surface, not a shard that is below the threshold on its own', () => {
    const weak = shard(1, ['a.ts'], strykerReport({ 'a.ts': [mutant('0', 'Survived')] }, 'x'));
    const strong = shard(
      2,
      ['b.ts'],
      strykerReport({ 'b.ts': many('Killed', 19).map((status, at) => mutant(String(at), status)) }, 'y'),
    );
    const merged = merge([weak, strong], ['a.ts', 'b.ts']);
    if (!merged.ok) throw new Error(merged.reason);

    expect(judgeFloor(merged.report, 90)).toMatchObject({ passed: true, score: 95 });
  });
});

describe('the times of the shards', () => {
  it('lists each shard and marks the slowest', () => {
    const times = shardTimes([shard(1, [], undefined, 65), shard(2, [], undefined, 420)]);

    expect(renderShardTimes(times)).toBe(
      [
        '## Mutation shards',
        '',
        '| Shard | Stryker time |',
        '| --- | ---: |',
        '| 1 | 1m 5s |',
        '| 2 | 7m 0s, **slowest** |',
        '',
        '',
      ].join('\n'),
    );
  });

  it('shows a shard that recorded no time as unknown', () => {
    const times = shardTimes([{ shard: 1, manifest: undefined, report: undefined }, shard(2, [], undefined, 9)]);

    expect(renderShardTimes(times)).toContain('| 1 | unknown |\n| 2 | 0m 9s, **slowest** |');
  });

  it('dates the start of the run from the first shard to start', () => {
    expect(shardTimes([shard(2, [], undefined), shard(1, [], undefined)]).startedAt).toBe(1001);
  });
});
