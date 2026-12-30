import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import stryker, { reportersFor } from '../../stryker.config';
import { runToLog, withLogPath } from '../run-logged';
import { REPO_ROOT } from '../run-command';
import {
  LOCAL_STRYKER_LOG,
  buildChangeReport,
  exitCodeOf,
  verdictOf,
  parseLocalArguments,
  planLocalRun,
  type DiffReader,
  renderChangeReport,
  TOLERATED_REGISTER,
  type ChangeReport,
  type BaselineInput,
  selectBaseline,
} from '../change-score';
import { discoverUncovered } from '../discover-mutants';

type FakeAnswer =
  | 'silent'
  | 'exit'
  | { readonly result: unknown }
  | { readonly error: { readonly code: number; readonly message: string } };

const fakeStrykerServer = (dir: string, answer: FakeAnswer): string => {
  const bin = path.join(dir, 'node_modules', '@stryker-mutator', 'core', 'bin');
  mkdirSync(bin, { recursive: true });
  const server = path.join(bin, 'stryker.js');
  writeFileSync(
    server,
    `const answer = ${JSON.stringify(answer)};
require('node:fs').writeFileSync('server.pid', String(process.pid));
if (answer === 'exit') process.exit(3);
setInterval(() => {}, 1000);
const send = (message) => {
  const body = JSON.stringify(message);
  process.stdout.write('Content-Length: ' + Buffer.byteLength(body) + '\\r\\n\\r\\n' + body);
};
let buffer = '';
process.stdin.on('data', (data) => {
  buffer += data;
  for (;;) {
    const header = /^Content-Length: (\\d+)\\r\\n\\r\\n/.exec(buffer);
    if (header === null || buffer.length < header[0].length + Number(header[1])) return;
    const end = header[0].length + Number(header[1]);
    const request = JSON.parse(buffer.slice(header[0].length, end));
    buffer = buffer.slice(end);
    if (answer === 'silent') continue;
    if (request.method === 'configure') send({ jsonrpc: '2.0', id: request.id, result: { version: '0.4.0' } });
    else send({ jsonrpc: '2.0', id: request.id, ...answer });
  }
});
`,
  );
  return server;
};

type Status =
  | 'Killed'
  | 'Survived'
  | 'NoCoverage'
  | 'Timeout'
  | 'CompileError'
  | 'RuntimeError'
  | 'Ignored'
  | 'Pending';

type Mutant = {
  readonly status: Status;
  readonly line: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly mutator?: string;
  readonly original?: string;
  readonly replacement?: string;
  readonly killedBy?: readonly string[];
};

const MUTATE = stryker.mutate;
const RUN_DAY = '2026-11-25';
const NO_TOLERANCE = { register: '[]', runDay: RUN_DAY };

const mutant = (status: Status, line: number, rest: Partial<Mutant> = {}): Mutant => ({
  status,
  line,
  ...rest,
});

const many = (count: number, status: Status, line = 1): readonly Mutant[] =>
  Array.from({ length: count }, () => mutant(status, line));

const sourceOf = (mutants: readonly Mutant[]): string => {
  const lines: string[] = [];
  for (const m of mutants) {
    if (m.original === undefined) continue;
    while (lines.length < m.line) lines.push('');
    lines[m.line - 1] = `  ${m.original}`;
  }
  return lines.join('\n');
};

const strykerReport = (
  files: Record<string, readonly Mutant[]>,
  tests: Record<string, string> = {},
): string =>
  JSON.stringify({
    schemaVersion: '1.0',
    testFiles: {
      'tests.test.ts': { tests: Object.entries(tests).map(([id, name]) => ({ id, name })) },
    },
    thresholds: { high: 95, low: 90, break: 90 },
    files: Object.fromEntries(
      Object.entries(files).map(([name, mutants]) => [
        name,
        {
          language: 'typescript',
          source: sourceOf(mutants),
          mutants: mutants.map((m, index) => ({
            id: `${name}#${String(index)}`,
            mutatorName: m.mutator ?? 'ConditionalExpression',
            replacement: m.replacement ?? 'true',
            status: m.status,
            ...(m.killedBy === undefined ? {} : { killedBy: m.killedBy }),
            location: {
              start: { line: m.line, column: 3 },
              end: {
                line: m.endLine ?? m.line,
                column: m.endColumn ?? (m.original === undefined ? 9 : 3 + m.original.length),
              },
            },
          })),
        },
      ]),
    ),
  });

const created = (file: string, lines: number): string =>
  [
    `diff --git a/${file} b/${file}`,
    'new file mode 100644',
    'index 0000000..1111111',
    '--- /dev/null',
    `+++ b/${file}`,
    `@@ -0,0 +1,${String(lines)} @@`,
    ...Array.from({ length: lines }, (_, i) => `+line ${String(i + 1)}`),
  ].join('\n');

type Hunk = readonly [start: number, count: number];

const edits = (from: string, to: string, hunks: readonly Hunk[]): readonly string[] => [
  'index 1111111..2222222 100644',
  `--- a/${from}`,
  `+++ b/${to}`,
  ...hunks.flatMap(([start, count]) => [
    `@@ -${String(start)},${String(count)} +${String(start)},${String(count)} @@`,
    ...Array.from({ length: count }, () => '-old'),
    ...Array.from({ length: count }, () => '+new'),
  ]),
];

const modified = (file: string, ...hunks: readonly Hunk[]): string =>
  [`diff --git a/${file} b/${file}`, ...edits(file, file, hunks)].join('\n');

const renamed = (from: string, to: string, ...hunks: readonly Hunk[]): string =>
  [
    `diff --git a/${from} b/${to}`,
    `similarity index ${hunks.length === 0 ? '100' : '90'}%`,
    `rename from ${from}`,
    `rename to ${to}`,
    ...(hunks.length === 0 ? [] : edits(from, to, hunks)),
  ].join('\n');

const deleted = (file: string, lines: number): string =>
  [
    `diff --git a/${file} b/${file}`,
    'deleted file mode 100644',
    'index 1111111..0000000',
    `--- a/${file}`,
    '+++ /dev/null',
    `@@ -1,${String(lines)} +0,0 @@`,
    ...Array.from({ length: lines }, (_, i) => `-line ${String(i + 1)}`),
  ].join('\n');

const complete = (report: ChangeReport): Extract<ChangeReport, { state: 'complete' }> => {
  if (report.state !== 'complete') throw new Error(`expected a complete report, got ${report.reason}`);
  return report;
};

const build = (
  files: Record<string, readonly Mutant[]>,
  diff: string,
): Extract<ChangeReport, { state: 'complete' }> =>
  complete(buildChangeReport({ ...NO_TOLERANCE, report: strykerReport(files), diff, mutate: MUTATE, elapsedMs: 1 }));

const changeScoreLine = (report: ChangeReport): string | undefined =>
  renderChangeReport(report)
    .split('\n')
    .find((line) => line.startsWith('**Change score:**'));

const OLD = 'packages/core/src/ledger/domain/entry.ts';
const NEW = 'packages/core/src/ledger/domain/balance.ts';
const MOVED = 'packages/core/src/ledger/domain/posting.ts';
const ROUTER = 'apps/web/server/routers/ledger.ts';
const TYPES = 'packages/contracts/src/ledger-types.ts';

describe('the Change score', () => {
  it('scores a new file whose tests kill nothing low while the whole surface stays above the floor', () => {
    const report = build(
      { [OLD]: many(200, 'Killed'), [NEW]: many(10, 'Survived', 2) },
      created(NEW, 4),
    );

    expect(report.change).toMatchObject({ mutants: 10, score: 0 });
    expect(report.surface?.score).toBeGreaterThanOrEqual(90);
    expect(report.surface?.mutants).toBe(210);
  });

  it('counts every mutant of a file the pull request creates, beyond the lines of its hunks', () => {
    const report = build({ [NEW]: [mutant('Killed', 1), mutant('Survived', 40)] }, created(NEW, 2));

    expect(report.change).toMatchObject({ mutants: 2, score: 50 });
  });

  it('counts only the mutants that overlap an added or modified line of a modified file', () => {
    const report = build(
      {
        [OLD]: [
          mutant('Killed', 4),
          mutant('Survived', 10),
          mutant('Survived', 11),
          mutant('NoCoverage', 30),
        ],
      },
      modified(OLD, [10, 2]),
    );

    expect(report.change).toMatchObject({ mutants: 2, score: 0 });
    expect(report.files.map((file) => file.counts.survived)).toEqual([2]);
  });

  it('counts a mutant on the first and on the last line of a hunk, and not on the line after it', () => {
    const report = build(
      {
        [OLD]: [
          mutant('Killed', 9),
          mutant('Killed', 10),
          mutant('Survived', 12),
          mutant('Killed', 13),
        ],
      },
      modified(OLD, [10, 3]),
    );

    expect(report.change).toMatchObject({ mutants: 2, score: 50 });
  });

  it('counts a mutant that starts before a hunk and ends inside it', () => {
    const report = build(
      { [OLD]: [mutant('Survived', 5, { endLine: 10 }), mutant('Killed', 5, { endLine: 9 })] },
      modified(OLD, [10, 1]),
    );

    expect(report.change).toMatchObject({ mutants: 1, score: 0 });
  });

  it('does not count a mutant whose exclusive end falls at the first column of a hunk', () => {
    const report = build(
      { [OLD]: [mutant('Survived', 5, { endLine: 10, endColumn: 1 })] },
      modified(OLD, [10, 1]),
    );

    expect(report.change).toMatchObject({ mutants: 0, score: null });
  });

  it('counts no line for a hunk that only deletes', () => {
    const diff = [
      `diff --git a/${OLD} b/${OLD}`,
      'index 1111111..2222222 100644',
      `--- a/${OLD}`,
      `+++ b/${OLD}`,
      '@@ -10,2 +9,0 @@',
      '-gone',
      '-gone',
    ].join('\n');

    const report = build({ [OLD]: [mutant('Survived', 9), mutant('Survived', 10)] }, diff);

    expect(report.change).toMatchObject({ mutants: 0, score: null });
  });

  it('reads a hunk header that omits its count as one line', () => {
    const diff = [
      `diff --git a/${OLD} b/${OLD}`,
      `--- a/${OLD}`,
      `+++ b/${OLD}`,
      '@@ -7 +7 @@',
      '-old',
      '+new',
    ].join('\n');

    const report = build({ [OLD]: [mutant('Killed', 7), mutant('Survived', 8)] }, diff);

    expect(report.change).toMatchObject({ mutants: 1, score: 100 });
  });

  it('counts the way Stryker does: timeouts as detected, errors and ignored outside the denominator', () => {
    const report = build(
      {
        [NEW]: [
          mutant('Killed', 1),
          mutant('Timeout', 1),
          mutant('Survived', 1),
          mutant('NoCoverage', 1),
          mutant('CompileError', 1),
          mutant('RuntimeError', 1),
          mutant('Ignored', 1),
        ],
      },
      created(NEW, 1),
    );

    expect(report.change).toMatchObject({ mutants: 7, score: 50 });
    expect(report.files[0]?.counts).toEqual({
      killed: 1,
      survived: 1,
      noCoverage: 1,
      timeout: 1,
      errors: 2,
      ignored: 1,
    });
  });

  it('is not applicable, never 100, when no mutant overlaps the change', () => {
    const report = build({ [OLD]: many(3, 'Killed', 50) }, modified(OLD, [1, 1]));

    expect(report.change).toMatchObject({ mutants: 0, score: null });
    expect(changeScoreLine(report)).toMatch(/^\*\*Change score:\*\* N\/A: /);
    expect(changeScoreLine(report)).not.toContain('100');
  });

  it('counts no file outside the mutate patterns, even when the report holds it', () => {
    const report = build({ [ROUTER]: many(2, 'Survived') }, created(ROUTER, 3));

    expect(report.change).toMatchObject({ mutants: 0, score: null });
    expect(report.files).toEqual([]);
  });

  it('counts the errors and ignored mutants of the change apart from its score', () => {
    const report = build(
      {
        [NEW]: [
          mutant('Killed', 1),
          mutant('CompileError', 1),
          mutant('RuntimeError', 1),
          mutant('Ignored', 1),
        ],
      },
      created(NEW, 1),
    );

    expect(report.change).toEqual({
      mutants: 4,
      score: 100,
      counts: { killed: 1, survived: 0, noCoverage: 0, timeout: 0, errors: 2, ignored: 1 },
    });
  });

  it('lists each changed file with its unkilled mutants, location and mutator', () => {
    const report = build(
      {
        [NEW]: [
          mutant('Killed', 1),
          mutant('NoCoverage', 3, { mutator: 'StringLiteral' }),
          mutant('Survived', 2, { mutator: 'EqualityOperator' }),
        ],
        [OLD]: [mutant('Survived', 4, { mutator: 'BlockStatement' })],
      },
      [modified(OLD, [4, 1]), created(NEW, 3)].join('\n'),
    );

    expect(report.files).toEqual([
      {
        path: NEW,
        kind: 'created',
        counts: { killed: 1, survived: 1, noCoverage: 1, timeout: 0, errors: 0, ignored: 0 },
        score: 33.33,
        unkilled: [
          { line: 2, column: 3, mutator: 'EqualityOperator', status: 'Survived' },
          { line: 3, column: 3, mutator: 'StringLiteral', status: 'NoCoverage' },
        ],
        tolerated: [],
      },
      {
        path: OLD,
        kind: 'modified',
        counts: { killed: 0, survived: 1, noCoverage: 0, timeout: 0, errors: 0, ignored: 0 },
        score: 0,
        unkilled: [{ line: 4, column: 3, mutator: 'BlockStatement', status: 'Survived' }],
        tolerated: [],
      },
    ]);
  });
});

describe('every changed file', () => {
  it('counts nothing of a file only renamed, and lists it as moved', () => {
    const report = build({ [MOVED]: many(3, 'Survived', 2) }, renamed(OLD, MOVED));

    expect(report.change).toMatchObject({ mutants: 0, score: null });
    expect(report.files).toEqual([]);
    expect(report.unmeasured).toEqual([{ path: MOVED, from: OLD, kind: 'renamed', reason: 'moved' }]);
  });

  it('counts only the edited lines of a file renamed with edits', () => {
    const report = build(
      { [MOVED]: [mutant('Survived', 2), mutant('Killed', 7), mutant('Survived', 30)] },
      renamed(OLD, MOVED, [7, 1]),
    );

    expect(report.change).toMatchObject({ mutants: 1, score: 100 });
    expect(report.files).toMatchObject([{ path: MOVED, from: OLD, kind: 'renamed' }]);
    expect(report.unmeasured).toEqual([]);
  });

  it('counts nothing of a deleted file, and lists it as deleted', () => {
    const report = build({ [OLD]: many(2, 'Survived') }, deleted(OLD, 4));

    expect(report.change).toMatchObject({ mutants: 0, score: null });
    expect(report.unmeasured).toEqual([{ path: OLD, kind: 'deleted', reason: 'deleted' }]);
  });

  it('lists a file outside the mutate patterns as excluded', () => {
    const report = build({ [OLD]: many(2, 'Killed') }, modified(ROUTER, [3, 1]));

    expect(report.unmeasured).toEqual([{ path: ROUTER, kind: 'modified', reason: 'excluded' }]);
  });

  it('lists a file inside the mutate patterns whose report entry holds no mutant as non-mutatable', () => {
    const report = build({ [TYPES]: [], [OLD]: many(2, 'Killed') }, created(TYPES, 5));

    expect(report.change).toMatchObject({ mutants: 0, score: null });
    expect(report.unmeasured).toEqual([{ path: TYPES, kind: 'created', reason: 'non-mutatable' }]);
  });

  it('lists a file inside the mutate patterns that the report omits as non-mutatable', () => {
    const report = build({ [OLD]: many(2, 'Killed') }, modified(TYPES, [1, 1]));

    expect(report.unmeasured).toEqual([{ path: TYPES, kind: 'modified', reason: 'non-mutatable' }]);
  });

  it('lists a modified file whose edited lines hold no mutant apart from the measured ones', () => {
    const report = build({ [OLD]: many(2, 'Killed', 50) }, modified(OLD, [1, 1]));

    expect(report.files).toEqual([]);
    expect(report.unmeasured).toEqual([{ path: OLD, kind: 'modified', reason: 'no-changed-mutant' }]);
  });

  it('classifies every file of one diff, measured or not, each in path order', () => {
    const report = build(
      { [NEW]: many(2, 'Killed'), [OLD]: many(1, 'Killed'), [MOVED]: many(1, 'Killed') },
      [
        created(NEW, 2),
        modified(ROUTER, [1, 1]),
        created(TYPES, 3),
        deleted(OLD, 1),
        renamed('packages/core/src/ledger/domain/old-posting.ts', MOVED),
      ].join('\n'),
    );

    expect(report.files.map(({ path: file }) => file)).toEqual([NEW]);
    expect(report.unmeasured.map(({ path: file, reason }) => [file, reason])).toEqual([
      [ROUTER, 'excluded'],
      [TYPES, 'non-mutatable'],
      [OLD, 'deleted'],
      [MOVED, 'moved'],
    ]);
  });
});

describe('a small change', () => {
  it('is a small sample below 20 scored Changed mutants', () => {
    expect(build({ [NEW]: many(19, 'Killed') }, created(NEW, 1)).smallSample).toBe(true);
  });

  it('is no small sample at 20 scored Changed mutants', () => {
    expect(
      build({ [NEW]: [...many(10, 'Timeout'), ...many(5, 'Survived'), ...many(5, 'NoCoverage')] }, created(NEW, 1))
        .smallSample,
    ).toBe(false);
  });

  it('is a small sample when errors and ignored mutants take the Changed mutants past 20 but the scored stay below', () => {
    const report = build(
      { [NEW]: [...many(19, 'Killed'), ...many(2, 'CompileError'), ...many(2, 'Ignored')] },
      created(NEW, 1),
    );

    expect(report.change.mutants).toBe(23);
    expect(report.smallSample).toBe(true);
  });

  it('is no small sample with no Changed mutant, being not applicable', () => {
    expect(build({ [OLD]: many(2, 'Killed', 50) }, modified(OLD, [1, 1])).smallSample).toBe(false);
  });

  it('shows raw counts, never N/A, when every Changed mutant is an error or ignored', () => {
    const report = build(
      { [NEW]: [mutant('RuntimeError', 1), mutant('Ignored', 1)] },
      created(NEW, 1),
    );

    expect(report.smallSample).toBe(true);
    expect(changeScoreLine(report)).toBe(
      '**Change score:** 0 scored of 2 Changed mutants, fewer than 20 scored: 0 killed, 0 timeout, 0 survived, 0 no coverage, 1 error, 1 ignored. The target is zero untriaged survived or no-coverage mutants, and none remain.',
    );
  });

  it('shows its raw counts and the rule of zero survived or no-coverage mutants instead of a percentage', () => {
    const report = build(
      {
        [NEW]: [
          mutant('Killed', 1),
          mutant('Killed', 1),
          mutant('Timeout', 1),
          mutant('Survived', 1),
          mutant('NoCoverage', 1),
          mutant('CompileError', 1),
          mutant('Ignored', 1),
        ],
      },
      created(NEW, 1),
    );
    expect(changeScoreLine(report)).toBe(
      '**Change score:** 5 scored of 7 Changed mutants, fewer than 20 scored: 2 killed, 1 timeout, 1 survived, 1 no coverage, 1 error, 1 ignored. The target is zero untriaged survived or no-coverage mutants, and 2 remain.',
    );
  });

  it('meets its target with no survived or no-coverage mutant', () => {
    expect(changeScoreLine(build({ [NEW]: many(3, 'Killed') }, created(NEW, 1)))).toContain('The target is zero untriaged survived or no-coverage mutants, and none remain.');
  });
});

describe('an incomplete run', () => {
  const diff = created(NEW, 1);

  it('is incomplete, never a score, when the report is missing', () => {
    const report = buildChangeReport({ ...NO_TOLERANCE, report: undefined, diff, mutate: MUTATE, elapsedMs: 1 });

    expect(report.state).toBe('incomplete');
    expect(renderChangeReport(report)).toContain('Incomplete');
    expect(renderChangeReport(report)).not.toMatch(/\d%/);
    expect(renderChangeReport(report)).toContain('neither Stryker nor the merge of the shard reports wrote a JSON report');
  });

  it('is incomplete when the report is not JSON', () => {
    expect(
      buildChangeReport({ ...NO_TOLERANCE, report: '{"files": {', diff, mutate: MUTATE, elapsedMs: 1 }).state,
    ).toBe('incomplete');
  });

  it('is incomplete when the report is not a Stryker report', () => {
    expect(
      buildChangeReport({ ...NO_TOLERANCE, report: '{"files": 3}', diff, mutate: MUTATE, elapsedMs: 1 }).state,
    ).toBe('incomplete');
  });

  it('is incomplete when a mutant in the report was never run', () => {
    const report = strykerReport({ [OLD]: many(50, 'Killed'), [NEW]: [mutant('Pending', 1)] });

    expect(buildChangeReport({ ...NO_TOLERANCE, report, diff, mutate: MUTATE, elapsedMs: 1 }).state).toBe(
      'incomplete',
    );
  });

  it('is incomplete when a pending mutant lies outside the change', () => {
    const report = strykerReport({ [OLD]: [mutant('Pending', 1)], [NEW]: many(2, 'Killed') });

    expect(buildChangeReport({ ...NO_TOLERANCE, report, diff, mutate: MUTATE, elapsedMs: 1 }).state).toBe(
      'incomplete',
    );
  });
});

describe('the rendered report', () => {
  const report = build(
    {
      [OLD]: many(97, 'Killed'),
      [NEW]: [...many(19, 'Killed'), mutant('Survived', 2, { mutator: 'EqualityOperator' })],
    },
    created(NEW, 2),
  );
  const markdown = renderChangeReport({ ...report, elapsedMs: 492_000 });

  it('states the Change score against its target, apart from the whole-surface score', () => {
    expect(markdown).toContain(
      '**Change score:** 95.00% of 20 Changed mutants, against a target of 95%',
    );
    expect(markdown).toContain('**Whole-surface score:** 99.15% of 117 mutants');
  });

  it('states the verdict', () => {
    expect(markdown).toContain('**Verdict:** passed. 1 untriaged of 20 scored, against a limit of 1');
    expect(markdown).not.toContain('The Change score is advisory');
  });

  it('lists each changed file with its counts and its unkilled mutants', () => {
    expect(markdown).toContain(`| \`${NEW}\` | created | 19 | 1 | 0 | 0 | 0 | 0 | 95.00% |`);
    expect(markdown).toContain(`- \`${NEW}:2:3\` EqualityOperator, Survived`);
  });

  it('states the elapsed time', () => {
    expect(markdown).toContain('8m 12s');
  });
});

describe('the rendered files not measured', () => {
  const report = build(
    { [NEW]: many(20, 'Killed'), [OLD]: many(1, 'Killed', 40), [MOVED]: many(1, 'Killed') },
    [
      created(NEW, 2),
      modified(ROUTER, [1, 1]),
      created(TYPES, 3),
      modified(OLD, [1, 1]),
      deleted('packages/core/src/ledger/domain/gone.ts', 1),
      renamed('packages/core/src/ledger/domain/old-posting.ts', MOVED),
    ].join('\n'),
  );
  const [measured = '', notMeasured = ''] = renderChangeReport(report).split('### Not measured');

  it('lists only the measured file in the table', () => {
    expect(measured).toContain(`| \`${NEW}\` | created |`);
    for (const file of [ROUTER, TYPES, OLD, MOVED, 'gone.ts']) {
      expect(measured).not.toContain(file);
    }
  });

  it('lists every other file apart, with why it was not measured', () => {
    expect(notMeasured).toContain(
      `- \`${ROUTER}\`, modified: excluded, outside the \`mutate\` patterns`,
    );
    expect(notMeasured).toContain(
      `- \`${TYPES}\`, created: non-mutatable, inside the \`mutate\` patterns with no mutant`,
    );
    expect(notMeasured).toContain(
      `- \`${OLD}\`, modified: no Changed mutant, no mutant on an edited line`,
    );
    expect(notMeasured).toContain(
      '- `packages/core/src/ledger/domain/gone.ts`, deleted: contributes nothing',
    );
    expect(notMeasured).toContain(
      `- \`${MOVED}\`, renamed from \`packages/core/src/ledger/domain/old-posting.ts\`: moved with no edited line`,
    );
  });

  it('shows no section of files not measured when every file is measured', () => {
    expect(
      renderChangeReport(build({ [NEW]: many(1, 'Killed') }, created(NEW, 1))),
    ).not.toContain('Not measured');
  });
});

describe('the rendered report of a change with no Changed mutant', () => {
  const markdown = renderChangeReport(
    build({ [OLD]: many(1, 'Killed', 40) }, modified(ROUTER, [1, 1])),
  );

  it('shows N/A rather than a score', () => {
    expect(markdown).toContain('**Change score:** N/A');
    expect(markdown).not.toMatch(/Change score:\*\* \d/);
  });

  it('still lists the files not measured', () => {
    expect(markdown).toContain(`### Not measured\n\n- \`${ROUTER}\`, modified: excluded`);
  });
});

describe('the Stryker configuration', () => {
  it('writes the JSON report the change report reads', () => {
    expect(stryker.reporters).toContain('json');
    expect(stryker.jsonReporter.fileName).toBe('reports/mutation/mutation.json');
  });

  it('keeps the html and json reports and drops the clear-text list', () => {
    expect(stryker.reporters).toContain('html');
    expect(stryker.reporters).toContain('json');
    expect(stryker.reporters).not.toContain('clear-text');
  });

  it('includes the progress bar only when output is a terminal', () => {
    expect(reportersFor(true)).toEqual(['progress', 'html', 'json']);
    expect(reportersFor(false)).toEqual(['html', 'json']);
  });

  it('keeps the floor of 90', () => {
    expect(stryker.thresholds).toEqual({ high: 95, low: 90, break: 90 });
  });
});

describe('the output of the local Change score run', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const scratch = (): string => {
    const dir = mkdtempSync(path.join(tmpdir(), 'local-change-score-'));
    dirs.push(dir);
    return dir;
  };

  const SOURCE = 'packages/contracts/src/x.ts';
  const NOISE = 'stryker stdout noise';
  const ERROR_NOISE = 'stryker stderr noise';

  const repository = (): string => {
    const dir = scratch();
    const git = (...args: string[]): void => {
      spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    };
    git('init', '-q');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'test');
    writeFileSync(path.join(dir, 'README.md'), 'one\n');
    writeFileSync(path.join(dir, TOLERATED_REGISTER), '[]\n');
    git('add', '.');
    git('commit', '-q', '-m', 'first');
    return dir;
  };

  const fakePnpm = (dir: string, script: readonly string[]): NodeJS.ProcessEnv => {
    const bin = path.join(dir, 'fake-bin');
    mkdirSync(bin);
    writeFileSync(path.join(bin, 'pnpm'), ['#!/bin/sh', ...script, ''].join('\n'), { mode: 0o755 });
    return { ...process.env, PATH: `${bin}${path.delimiter}${process.env['PATH'] ?? ''}` };
  };

  const withFakeStryker = (dir: string, exitCode: number, report: string): NodeJS.ProcessEnv => {
    writeFileSync(path.join(dir, 'fixture.json'), report);
    return fakePnpm(dir, [
      `echo "${NOISE}"`,
      `echo "${ERROR_NOISE}" >&2`,
      `cp "${path.join(dir, 'fixture.json')}" reports/mutation-changed/mutation.json`,
      `exit ${String(exitCode)}`,
    ]);
  };

  const runLocal = (
    dir: string,
    env: NodeJS.ProcessEnv = process.env,
    args: readonly string[] = ['--base', 'HEAD'],
  ) =>
    spawnSync(process.execPath, [path.join(REPO_ROOT, 'tools', 'change-score-local.ts'), ...args], {
      cwd: dir,
      env,
      encoding: 'utf8',
    });

  const createSource = (dir: string): void => {
    mkdirSync(path.join(dir, path.dirname(SOURCE)), { recursive: true });
    writeFileSync(path.join(dir, SOURCE), 'export const x = 1;\n');
  };

  it('prints the summary alone, naming no log, when no changed file is mutated', () => {
    const dir = repository();
    writeFileSync(path.join(dir, 'README.md'), 'two\n');

    const run = runLocal(dir);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('## Change score');
    expect(run.stdout).not.toContain('Stryker output');
    expect(run.stderr).toBe('');
  });

  it('keeps Stryker output off the console and names its log when Stryker ran', () => {
    const dir = repository();
    createSource(dir);
    const env = withFakeStryker(dir, 0, strykerReport({ [SOURCE]: many(25, 'Killed') }));

    const run = runLocal(dir, env);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('## Change score');
    expect(run.stdout).toContain(`Stryker output: \`${LOCAL_STRYKER_LOG}\``);
    expect(run.stdout).not.toContain(NOISE);
    expect(run.stderr).not.toContain(ERROR_NOISE);
    expect(readFileSync(path.join(dir, LOCAL_STRYKER_LOG), 'utf8')).toBe(`${NOISE}\n${ERROR_NOISE}\n`);
  });

  it('prints the tail of the log and exits non-zero when Stryker fails', () => {
    const dir = repository();
    createSource(dir);
    const env = withFakeStryker(dir, 2, '{}');

    const run = runLocal(dir, env);

    expect(run.status).toBe(1);
    expect(run.stdout).toContain('Stryker failed with exit status 2');
    expect(run.stdout).toContain(`Stryker output: \`${LOCAL_STRYKER_LOG}\``);
    expect(run.stdout).not.toContain(NOISE);
    expect(run.stderr).toContain(ERROR_NOISE);
  });

  const withoutReport = (dir: string, answer: FakeAnswer, testsRun?: readonly object[]): NodeJS.ProcessEnv => {
    fakeStrykerServer(dir, answer);
    const record =
      testsRun === undefined
        ? []
        : [
            'events=$(sed -n \'s/.*"eventReporter":{"baseDir":"\\([^"]*\\)".*/\\1/p\' "$config")',
            'grep -q \'"event-recorder"\' "$config" || exit 0',
            'mkdir -p "$events"',
            `echo '${JSON.stringify({ result: { tests: testsRun } })}' > "$events/00000-onDryRunCompleted.json"`,
          ];
    return fakePnpm(dir, [
      'for config; do :; done',
      'grep -q \'"allowEmpty":true\' "$config" || { echo "No tests were executed"; exit 1; }',
      ...record,
    ]);
  };

  const withoutRelatedTest = (dir: string, answer: FakeAnswer): NodeJS.ProcessEnv =>
    withoutReport(dir, answer, []);

  const TWO_LINES = 'export const x = 1 > 0;\nexport const y = 2;\n';

  const discovered = (line: number, rest: { readonly status?: string } = {}): FakeAnswer => ({
    result: {
      files: {
        [SOURCE]: {
          mutants: [
            {
              id: '0',
              mutatorName: 'ConditionalExpression',
              replacement: 'true',
              location: { start: { line, column: 18 }, end: { line, column: 23 } },
              ...rest,
            },
          ],
        },
      },
    },
  });

  const writeSource = (dir: string, text: string): void => {
    mkdirSync(path.join(dir, path.dirname(SOURCE)), { recursive: true });
    writeFileSync(path.join(dir, SOURCE), text);
  };

  const commitSource = (dir: string): void => {
    writeSource(dir, TWO_LINES);
    for (const args of [['add', SOURCE], ['commit', '-q', '-m', 'source']]) {
      spawnSync('git', args, { cwd: dir });
    }
  };

  it('is not applicable when no test is related to files that hold no mutant', () => {
    const dir = repository();
    createSource(dir);
    const env = withoutRelatedTest(dir, { result: { files: {} } });

    const run = runLocal(dir, env);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('**Verdict:** not applicable');
    expect(run.stdout).toContain(`- \`${SOURCE}\`, created: non-mutatable`);
  });

  it('is not applicable when no test is related and no mutant is on a changed line', () => {
    const dir = repository();
    commitSource(dir);
    writeSource(dir, TWO_LINES.replace('2', '3'));
    const env = withoutRelatedTest(dir, discovered(1));

    const run = runLocal(dir, env);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('**Verdict:** not applicable');
    expect(run.stdout).toContain('no Changed mutant');
  });

  it('fails and lists each Changed mutant as no coverage when no test is related', () => {
    const dir = repository();
    writeSource(dir, TWO_LINES);
    const env = withoutRelatedTest(dir, discovered(1));

    const run = runLocal(dir, env);

    expect(run.status).toBe(1);
    expect(run.stdout).toContain('**Verdict:** failed. 1 untriaged of 1 scored');
    expect(run.stdout).toContain(`- \`${SOURCE}:1:18\` ConditionalExpression, NoCoverage`);
  });

  it('gives a named file with no related test a File score of no coverage, failing nothing', () => {
    const dir = repository();
    commitSource(dir);
    const env = withoutRelatedTest(dir, discovered(1));

    const run = runLocal(dir, env, ['--file', SOURCE]);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('## File score');
    expect(run.stdout).toContain(`- \`${SOURCE}:1:18\` ConditionalExpression, NoCoverage`);
  });

  it('keeps a mutant Stryker ignores out of the score', () => {
    const dir = repository();
    createSource(dir);
    const env = withoutRelatedTest(dir, discovered(1, { status: 'Ignored' }));

    const run = runLocal(dir, env);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('**Verdict:** not applicable');
    expect(run.stdout).toContain('1 ignored');
  });

  it('is incomplete and exits non-zero when listing the mutants fails', () => {
    const dir = repository();
    createSource(dir);
    const env = withoutRelatedTest(dir, { error: { code: -32000, message: 'cannot instrument' } });

    const run = runLocal(dir, env);

    expect(run.status).toBe(1);
    expect(run.stdout).toContain('**Incomplete:** listing the mutants failed: cannot instrument');
  });

  it.each([
    ['a test was run', [{ id: '1', name: 'kills it' }]],
    ['nothing records what was run', undefined],
  ])('is incomplete, never a score, when the report is missing and %s', (_case, testsRun) => {
    const dir = repository();
    writeSource(dir, TWO_LINES);
    const env = withoutReport(dir, discovered(1), testsRun);

    const run = runLocal(dir, env);

    expect(run.status).toBe(1);
    expect(run.stdout).toContain('**Incomplete:** Stryker wrote no JSON report');
    expect(run.stdout).not.toContain('NoCoverage');
  });

  it('fails when the server cannot start', async () => {
    const dir = repository();

    const found = await discoverUncovered({
      command: 'a-command-that-does-not-exist-anywhere',
      args: [],
      cwd: dir,
      config: 'stryker.config.json',
      log: path.join(dir, 'stryker.log'),
      timeoutMs: 30_000,
    });

    if (found.ok) throw new Error('expected a failure');
    expect(found.reason).toContain('the server could not start');
  });

  const discover = (answer: FakeAnswer, timeoutMs: number) => {
    const dir = repository();
    const server = fakeStrykerServer(dir, answer);
    return {
      pid: () => Number(readFileSync(path.join(dir, 'server.pid'), 'utf8')),
      result: discoverUncovered({
        command: process.execPath,
        args: [server],
        cwd: dir,
        config: 'stryker.config.json',
        log: path.join(dir, 'stryker.log'),
        timeoutMs,
      }),
    };
  };

  const isRunning = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  it('gives up on a server that never answers, and stops it', async () => {
    const { result, pid } = discover('silent', 2000);

    expect(await result).toEqual({ ok: false, reason: 'no answer within 2s' });
    expect(isRunning(pid())).toBe(false);
  });

  it('stops the server once it has answered', async () => {
    const { result, pid } = discover({ result: { files: {} } }, 30_000);

    expect(await result).toEqual({ ok: true, report: JSON.stringify({ files: {} }) });
    expect(isRunning(pid())).toBe(false);
  });

  it('fails when the server exits without answering', async () => {
    const { result } = discover('exit', 30_000);

    expect(await result).toEqual({ ok: false, reason: 'the server exited without answering' });
  });

  it.each([
    ['holds no files', {}],
    ['holds a file with no mutant list', { files: { [SOURCE]: {} } }],
    ['names a file that cannot be read', { files: { 'absent.ts': { mutants: [] } } }],
  ])('fails when the answer %s', async (_case, result) => {
    expect((await discover({ result }, 30_000).result).ok).toBe(false);
  });
});

describe('running a command to a log file', () => {
  it('records the status and a command that cannot start in the log', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'run-logged-'));
    const log = path.join(dir, 'nested', 'run.log');

    const result = await runToLog({ command: 'a-command-that-does-not-exist-anywhere', log });

    expect(result.status).toBe(1);
    expect(readFileSync(log, 'utf8')).toContain('could not start');
    rmSync(dir, { recursive: true, force: true });
  });

  it('prints the summary followed by the path of the log', () => {
    expect(withLogPath('# Change score\n\nScore 95\n\n', 'reports/x.log')).toBe(
      '# Change score\n\nScore 95\n\nStryker output: `reports/x.log`\n',
    );
  });
});

describe('the Change score of a change with no whole-surface measure', () => {
  const local = (files: Record<string, readonly Mutant[]>, diff: string): ChangeReport =>
    buildChangeReport({ ...NO_TOLERANCE,
      measureSurface: false,
      report: strykerReport(files),
      diff,
      mutate: MUTATE,
      elapsedMs: 1,
    });

  const report = local({ [NEW]: [...many(19, 'Killed'), mutant('Survived', 2)] }, created(NEW, 2));

  it('knows no whole-surface score, and renders none', () => {
    expect(complete(report).surface).toBeUndefined();
    expect(renderChangeReport(report)).not.toContain('Whole-surface');
  });

  it('still states the Change score against its target and lists each unkilled mutant', () => {
    const markdown = renderChangeReport(report);
    expect(markdown).toContain('**Change score:** 95.00% of 20 Changed mutants, against a target of 95%');
    expect(markdown).toContain(`- \`${NEW}:2:3\` ConditionalExpression, Survived`);
  });

  it('names a change, not a pull request, when it is not applicable', () => {
    const markdown = renderChangeReport(local({ [OLD]: many(1, 'Killed', 40) }, modified(ROUTER, [1, 1])));
    expect(markdown).toContain('no mutant overlaps a line this change adds or modifies');
  });

  it('counts a block that extends beyond the changed line as a Changed mutant, as the pull request report does', () => {
    const input = {
      ...NO_TOLERANCE,
      report: strykerReport({ [OLD]: [mutant('Survived', 1, { endLine: 30 })] }),
      diff: modified(OLD, [10, 1]),
      mutate: MUTATE,
      elapsedMs: 1,
    };
    expect(complete(buildChangeReport({ ...input, measureSurface: false })).change.mutants).toBe(1);
    expect(complete(buildChangeReport(input)).change.mutants).toBe(1);
  });

  it('leaves the pull request report with its whole-surface score and the change scope', () => {
    const full = complete(
      buildChangeReport({ ...NO_TOLERANCE,
        report: strykerReport({ [OLD]: many(2, 'Killed') }),
        diff: modified(OLD, [1, 1]),
        mutate: MUTATE,
        elapsedMs: 1,
      }),
    );
    expect(full.surface?.mutants).toBe(2);
    expect(full.scope).toBe('change');
  });

  it('lists a file only moved, absent from the report, as moved', () => {
    const markdown = renderChangeReport(local({}, renamed(OLD, MOVED)));
    expect(markdown).toContain(`- \`${MOVED}\`, renamed from \`${OLD}\`: moved with no edited line`);
  });
});

describe('the arguments of the local run', () => {
  it('takes origin/main as the base by default', () => {
    expect(parseLocalArguments([])).toEqual({ ok: true, mode: 'change', base: 'origin/main' });
  });

  it('takes the base named by --base', () => {
    expect(parseLocalArguments(['--base', 'milestone/x'])).toEqual({
      ok: true,
      mode: 'change',
      base: 'milestone/x',
    });
  });

  it('refuses --base with no ref', () => {
    expect(parseLocalArguments(['--base']).ok).toBe(false);
    expect(parseLocalArguments(['--base', '--other']).ok).toBe(false);
  });

  it('refuses an argument it does not know', () => {
    expect(parseLocalArguments(['--other'])).toEqual({ ok: false, problem: 'unknown argument --other' });
  });

  it('takes every path named by a repeated --file', () => {
    expect(parseLocalArguments(['--file', OLD, '--file', NEW])).toEqual({
      ok: true,
      mode: 'file',
      files: [OLD, NEW],
    });
  });

  it('refuses --file with no path', () => {
    expect(parseLocalArguments(['--file']).ok).toBe(false);
    expect(parseLocalArguments(['--file', '--base', 'x']).ok).toBe(false);
  });

  it('refuses --file combined with --base, in either order', () => {
    expect(parseLocalArguments(['--file', OLD, '--base', 'x']).ok).toBe(false);
    expect(parseLocalArguments(['--base', 'x', '--file', OLD]).ok).toBe(false);
  });
});

describe('the plan of the local run', () => {
  const plan = (diff: string, args: readonly string[] = []) =>
    planLocalRun({ args, mutate: MUTATE, readDiff: () => ({ ok: true, diff }), exists: () => true });

  it('hands Stryker each changed file inside the mutate patterns, in path order', () => {
    const diff = [modified(OLD, [3, 1]), created(NEW, 2)].join('\n');
    expect(plan(diff)).toEqual({ kind: 'run', scope: 'change', diff, mutate: [NEW, OLD] });
  });

  it('hands over a file renamed with edits and never a file only moved', () => {
    const diff = [renamed(OLD, NEW, [3, 1]), renamed('packages/core/src/ledger/domain/a.ts', MOVED)].join('\n');
    expect(plan(diff)).toEqual({ kind: 'run', scope: 'change', diff, mutate: [NEW] });
  });

  it('plans no run for a change of deleted, excluded and only moved files, keeping the diff for the report', () => {
    const diff = [deleted(OLD, 3), modified(ROUTER, [1, 1]), renamed('packages/core/src/ledger/domain/a.ts', MOVED)].join('\n');
    expect(plan(diff)).toEqual({ kind: 'none', scope: 'change', diff });
  });

  it('plans no run for an empty change', () => {
    expect(plan('')).toEqual({ kind: 'none', scope: 'change', diff: '' });
  });

  it('reports not applicable, with the files not measured, when no run is planned', () => {
    const planned = plan(deleted(OLD, 3));
    if (planned.kind !== 'none') throw new Error('expected no run');
    const report = complete(
      buildChangeReport({ ...NO_TOLERANCE,
        measureSurface: false,
        report: JSON.stringify({ files: {} }),
        diff: planned.diff,
        mutate: MUTATE,
        elapsedMs: 1,
      }),
    );
    expect(report.change.mutants).toBe(0);
    expect(report.unmeasured.map((file) => file.reason)).toEqual(['deleted']);
  });

  it('returns an argument error without reading the diff', () => {
    let read = false;
    const readDiff: DiffReader = () => {
      read = true;
      return { ok: true, diff: '' };
    };
    const planned = planLocalRun({ args: ['--nope'], mutate: MUTATE, readDiff, exists: () => true });
    expect(planned).toEqual({ kind: 'error', problem: 'unknown argument --nope' });
    expect(read).toBe(false);
  });

  it('reads the diff against the base the arguments name', () => {
    const bases: string[] = [];
    planLocalRun({
      args: ['--base', 'milestone/x'],
      mutate: MUTATE,
      exists: () => true,
      readDiff: (base) => {
        bases.push(base);
        return { ok: true, diff: '' };
      },
    });
    expect(bases).toEqual(['milestone/x']);
  });

  it('returns the reason a diff could not be read', () => {
    const planned = planLocalRun({
      args: [],
      mutate: MUTATE,
      exists: () => true,
      readDiff: () => ({ ok: false, problem: 'no base' }),
    });
    expect(planned).toEqual({ kind: 'error', problem: 'no base' });
  });
});

describe('the File score', () => {
  const planned = (args: readonly string[], exists: (file: string) => boolean = () => true) => {
    let read = false;
    const result = planLocalRun({
      args,
      mutate: MUTATE,
      exists,
      readDiff: () => {
        read = true;
        return { ok: true, diff: '' };
      },
    });
    return { result, read };
  };

  const fileReport = (files: Record<string, readonly Mutant[]>, named: readonly string[]) => {
    const { result } = planned(named.flatMap((file) => ['--file', file]));
    if (result.kind !== 'run') throw new Error('expected a run');
    return buildChangeReport({ ...NO_TOLERANCE,
      scope: result.scope,
      measureSurface: false,
      report: strykerReport(files),
      diff: result.diff,
      mutate: MUTATE,
      elapsedMs: 1,
    });
  };

  it('plans a run over the named files whole, in path order and once each', () => {
    const { result, read } = planned(['--file', OLD, '--file', NEW, '--file', OLD]);
    expect(result).toMatchObject({ kind: 'run', scope: 'file', mutate: [NEW, OLD] });
    expect(read).toBe(false);
  });

  it('counts every mutant of a named file, whatever the lines', () => {
    const report = complete(fileReport({ [OLD]: [...many(18, 'Killed', 400), mutant('Survived', 900)] }, [OLD]));
    expect(report.scope).toBe('file');
    expect(report.change.mutants).toBe(19);
    expect(report.files[0]?.unkilled).toEqual([
      { line: 900, column: 3, mutator: 'ConditionalExpression', status: 'Survived' },
    ]);
  });

  it('counts the way a Change score counts, small sample included', () => {
    const killed = [...many(3, 'Killed'), mutant('Timeout', 4), mutant('CompileError', 5)];
    const file = complete(fileReport({ [OLD]: killed }, [OLD]));
    const change = build({ [OLD]: killed }, created(OLD, 5));
    expect(file.change).toEqual(change.change);
    expect(file.smallSample).toBe(true);
  });

  it('says File score and never Change score, with no whole-surface score', () => {
    const markdown = renderChangeReport(
      fileReport({ [OLD]: [...many(19, 'Killed'), mutant('Survived', 2)] }, [OLD]),
    );
    expect(markdown).toContain('## File score');
    expect(markdown).toContain('**File score:** 95.00% of 20 mutants, against a target of 95%');
    expect(markdown).toContain(`- \`${OLD}:2:3\` ConditionalExpression, Survived`);
    expect(markdown).toContain('The File score is advisory');
    expect(markdown).not.toContain('Change score');
    expect(markdown).not.toContain('Whole-surface');
  });

  it('lists a named file as measured whole, never as created', () => {
    const markdown = renderChangeReport(
      fileReport({ [OLD]: [...many(19, 'Killed'), mutant('Survived', 2)] }, [OLD]),
    );
    expect(markdown).toContain(`| \`${OLD}\` | whole | 19 | 1 | 0 | 0 | 0 | 0 | 95.00% |`);
    expect(markdown).not.toContain('created');
  });

  it('shows raw counts and the rule of zero below 20 scored mutants', () => {
    const markdown = renderChangeReport(fileReport({ [OLD]: [...many(3, 'Killed'), mutant('Survived', 2)] }, [OLD]));
    expect(markdown).toContain('**File score:** 4 scored of 4 mutants, fewer than 20 scored');
    expect(markdown).toContain('The target is zero untriaged survived or no-coverage mutants, and 1 remains.');
  });

  it('lists a named file holding no mutant as not measured', () => {
    const markdown = renderChangeReport(fileReport({ [OLD]: [] }, [OLD]));
    expect(markdown).toContain('**File score:** N/A: the named files hold no mutant.');
    expect(markdown).toContain(`- \`${OLD}\`, whole: non-mutatable`);
  });

  it('is incomplete as a File score, never a Change score, and mentions no whole-surface score', () => {
    const { result } = planned(['--file', OLD]);
    if (result.kind !== 'run') throw new Error('expected a run');
    const markdown = renderChangeReport(
      buildChangeReport({ ...NO_TOLERANCE,
        scope: 'file',
        measureSurface: false,
        report: undefined,
        diff: result.diff,
        mutate: MUTATE,
        elapsedMs: 1,
      }),
    );
    expect(markdown).toContain('There is no File score for this run.');
    expect(markdown).not.toContain('Change score');
    expect(markdown).not.toContain('whole-surface');
  });

  it('refuses a named file outside the mutate patterns, naming it', () => {
    expect(planned(['--file', ROUTER]).result).toEqual({
      kind: 'error',
      problem: `${ROUTER} is outside the mutate patterns`,
    });
  });

  it('refuses a named file that does not exist, naming it', () => {
    expect(planned(['--file', OLD], () => false).result).toEqual({
      kind: 'error',
      problem: `${OLD} does not exist`,
    });
  });

  it('refuses every unmeasurable file at once, so none starts a run', () => {
    const { result } = planned(['--file', OLD, '--file', ROUTER], (file) => file !== OLD);
    expect(result).toEqual({
      kind: 'error',
      problem: `${ROUTER} is outside the mutate patterns; ${OLD} does not exist`,
    });
  });

  it('reads a path written with a leading ./ as the same file', () => {
    expect(planned(['--file', `./${OLD}`]).result).toMatchObject({ mutate: [OLD] });
  });

  it('refuses --file with --base before reading any diff', () => {
    const { result, read } = planned(['--file', OLD, '--base', 'x']);
    expect(result.kind).toBe('error');
    expect(read).toBe(false);
  });
});

describe('the wording of an incomplete change report', () => {
  const diff = created(NEW, 1);

  it('mentions the whole-surface score of a pull request report', () => {
    const markdown = renderChangeReport(
      buildChangeReport({ ...NO_TOLERANCE, report: undefined, diff, mutate: MUTATE, elapsedMs: 1 }),
    );
    expect(markdown).toContain('There is no Change score and no whole-surface score for this run.');
  });

  it('mentions no whole-surface score for a local run', () => {
    const markdown = renderChangeReport(
      buildChangeReport({ ...NO_TOLERANCE, measureSurface: false, report: undefined, diff, mutate: MUTATE, elapsedMs: 1 }),
    );
    expect(markdown).toContain('There is no Change score for this run.');
    expect(markdown).not.toContain('whole-surface');
  });
});

const TEXT = "'a message'";
const BLANK = '""';

const entry = (rest: Record<string, unknown> = {}): Record<string, unknown> => ({
  file: OLD,
  mutator: 'StringLiteral',
  original: TEXT,
  replacement: BLANK,
  reason: 'Nothing branches on the message.',
  recorded: '2026-11-24',
  revisitBy: '2027-05-24',
  ...rest,
});

const without = (field: string): Record<string, unknown> =>
  Object.fromEntries(Object.entries(entry()).filter(([key]) => key !== field));

const survivor = (line: number, rest: Partial<Mutant> = {}): Mutant =>
  mutant('Survived', line, {
    mutator: 'StringLiteral',
    original: TEXT,
    replacement: BLANK,
    ...rest,
  });

const toleranceReport = (
  files: Record<string, readonly Mutant[]>,
  diff: string,
  entries: readonly Record<string, unknown>[],
  extra: Partial<Parameters<typeof buildChangeReport>[0]> = {},
): ChangeReport =>
  buildChangeReport({
    report: strykerReport(files),
    register: JSON.stringify(entries),
    runDay: RUN_DAY,
    diff,
    mutate: MUTATE,
    elapsedMs: 1,
    ...extra,
  });

const invalidReason = (report: ChangeReport): string => {
  if (report.state !== 'invalid') throw new Error(`expected an invalid report, got ${report.state}`);
  return report.reason;
};

describe('a tolerated mutant', () => {
  const files = { [OLD]: [survivor(5), mutant('Killed', 6)] };
  const diff = modified(OLD, [5, 2]);

  it('is listed apart, with its reason and revisit day, instead of among the untriaged', () => {
    const [file] = complete(toleranceReport(files, diff, [entry()])).files;

    expect(file?.unkilled).toEqual([]);
    expect(file?.tolerated).toEqual([
      {
        line: 5,
        column: 3,
        mutator: 'StringLiteral',
        reason: 'Nothing branches on the message.',
        revisitBy: '2027-05-24',
      },
    ]);
  });

  it('leaves every count and score as if the register were empty', () => {
    const tolerated = complete(toleranceReport(files, diff, [entry()]));
    const untouched = complete(toleranceReport(files, diff, []));

    expect(tolerated.change).toEqual(untouched.change);
    expect(tolerated.surface).toEqual(untouched.surface);
    expect(tolerated.change.counts.survived).toBe(1);
    expect(tolerated.change.score).toBe(50);
  });

  it('is still tolerated when its lines have moved', () => {
    const moved = { [OLD]: [survivor(40), mutant('Killed', 41)] };
    const [file] = complete(toleranceReport(moved, modified(OLD, [40, 2]), [entry()])).files;

    expect(file?.tolerated.map(({ line }) => line)).toEqual([40]);
  });

  it('is told apart from a survivor of the same mutator with other text', () => {
    const other = { [OLD]: [survivor(5), survivor(6, { original: "'other'" })] };
    const [file] = complete(toleranceReport(other, modified(OLD, [5, 2]), [entry()])).files;

    expect(file?.tolerated.map(({ line }) => line)).toEqual([5]);
    expect(file?.unkilled.map(({ line }) => line)).toEqual([6]);
  });

  it('is not tolerated when the replacement, the mutator or the file differs', () => {
    for (const other of [{ replacement: '"x"' }, { mutator: 'Other' }, { file: NEW }]) {
      const [file] = complete(toleranceReport(files, diff, [entry(other)])).files;
      expect(file?.tolerated).toEqual([]);
      expect(file?.unkilled).toHaveLength(1);
    }
  });

  it('is never a no-coverage mutant', () => {
    const uncovered = { [OLD]: [survivor(5, { status: 'NoCoverage' })] };
    const [file] = complete(toleranceReport(uncovered, diff, [entry()])).files;

    expect(file?.tolerated).toEqual([]);
    expect(file?.unkilled).toEqual([
      { line: 5, column: 3, mutator: 'StringLiteral', status: 'NoCoverage' },
    ]);
  });

  it('is not tolerated when the entry matches a second mutant of the file', () => {
    const twice = { [OLD]: [survivor(5), survivor(6)] };
    const [file] = complete(toleranceReport(twice, modified(OLD, [5, 2]), [entry()])).files;

    expect(file?.tolerated).toEqual([]);
    expect(file?.unkilled).toHaveLength(2);
  });

  it('is counted by the small sample against a target of zero untriaged mutants only', () => {
    const tolerated = complete(toleranceReport(files, diff, [entry()]));
    const untriaged = complete(toleranceReport(files, diff, []));

    expect(tolerated.smallSample).toBe(true);
    expect(tolerated.untriaged).toBe(0);
    expect(untriaged.untriaged).toBe(1);
    expect(changeScoreLine(tolerated)).toContain('and none remain.');
    expect(changeScoreLine(untriaged)).toContain('and 1 remains.');
  });

  it('counts a no-coverage mutant beside a tolerated survivor as untriaged', () => {
    const both = { [OLD]: [survivor(5), mutant('NoCoverage', 6)] };
    const report = complete(toleranceReport(both, modified(OLD, [5, 2]), [entry()]));

    expect(report.untriaged).toBe(1);
    expect(changeScoreLine(report)).toContain('and 1 remains.');
  });

  it('is rendered in its own section, with its reason and revisit day', () => {
    const markdown = renderChangeReport(toleranceReport(files, diff, [entry()]));

    expect(markdown).toContain('### Tolerated');
    expect(markdown).toContain(
      `- \`${OLD}:5:3\` StringLiteral, tolerated: Nothing branches on the message. Revisit by 2027-05-24.`,
    );
    expect(markdown).not.toContain('### Survived and no coverage');
  });

  it('keeps an untriaged survivor in its own section beside the tolerated one', () => {
    const both = { [OLD]: [survivor(5), mutant('Survived', 6)] };
    const markdown = renderChangeReport(toleranceReport(both, modified(OLD, [5, 2]), [entry()]));

    expect(markdown).toContain(`- \`${OLD}:6:3\` ConditionalExpression, Survived`);
    expect(markdown).toContain('### Tolerated');
  });

  it('shows no section when nothing is tolerated', () => {
    expect(renderChangeReport(toleranceReport(files, diff, []))).not.toContain('### Tolerated');
  });

  it('applies to the File score the same way', () => {
    const report = complete(
      toleranceReport({ [OLD]: [survivor(5)] }, created(OLD, 1), [entry()], {
        scope: 'file',
        measureSurface: false,
      }),
    );

    expect(report.files[0]?.tolerated).toHaveLength(1);
    expect(report.change.score).toBe(0);
    expect(report.untriaged).toBe(0);
  });
});

describe('the register summary', () => {
  const files = {
    [OLD]: [survivor(5), mutant('Killed', 6, { mutator: 'Other', original: 'x', replacement: 'y' })],
  };
  const diff = modified(OLD, [5, 2]);
  const summary = (
    entries: readonly Record<string, unknown>[],
    extra: Partial<Parameters<typeof buildChangeReport>[0]> = {},
    reported: Record<string, readonly Mutant[]> = files,
  ) => complete(toleranceReport(reported, diff, entries, extra)).register;
  const staleOf = (entries: readonly Record<string, unknown>[], reported = files) =>
    summary(entries, {}, reported).stale.map(({ why }) => why);

  it('keeps an entry out of expired on its revisit day and expired the day after', () => {
    expect(summary([entry({ revisitBy: '2026-11-25' })], { runDay: '2026-11-25' })).toMatchObject({
      tolerating: 1,
      expired: [],
    });
    expect(summary([entry({ revisitBy: '2026-11-25' })], { runDay: '2026-11-26' })).toMatchObject({
      tolerating: 0,
      expired: [{ file: OLD, revisitBy: '2026-11-25' }],
    });
  });

  it('treats the mutant of an expired entry as untriaged again', () => {
    const report = complete(
      toleranceReport(files, diff, [entry({ revisitBy: '2026-11-25' })], { runDay: '2026-11-26' }),
    );

    expect(report.untriaged).toBe(1);
    expect(report.files[0]?.tolerated).toEqual([]);
    expect(report.files[0]?.unkilled).toHaveLength(1);
  });

  it('reports an expired entry as expired and never as stale', () => {
    const report = summary([entry({ original: 'gone', revisitBy: '2026-11-24' })]);

    expect(report.expired).toHaveLength(1);
    expect(report.stale).toEqual([]);
  });

  it('reports an entry matching no mutant as stale', () => {
    expect(staleOf([entry({ original: "'other'" })])).toEqual(['no-match']);
  });

  it('reports an entry matching more than one mutant of its file as stale', () => {
    expect(staleOf([entry()], { [OLD]: [survivor(5), survivor(6)] })).toEqual(['ambiguous']);
  });

  it('reports an entry matching a Killed or NoCoverage mutant as stale', () => {
    expect(staleOf([entry()], { [OLD]: [survivor(5, { status: 'Killed' })] })).toEqual(['not-survived']);
    expect(staleOf([entry()], { [OLD]: [survivor(5, { status: 'NoCoverage' })] })).toEqual([
      'not-survived',
    ]);
  });

  it('reports an entry whose file is outside the mutate patterns as stale', () => {
    expect(staleOf([entry({ file: 'docs/outside.ts' })])).toEqual(['outside-mutate']);
  });

  it('counts only the entries that tolerate a mutant', () => {
    const report = summary([entry(), entry({ original: 'gone' })]);

    expect(report.tolerating).toBe(1);
    expect(report.stale).toHaveLength(1);
  });

  it('covers the whole surface, whatever files the change touched', () => {
    const elsewhere = { ...files, [NEW]: [survivor(3, { original: "'x'" })] };

    expect(summary([entry({ file: NEW, original: "'x'" })], {}, elsewhere).tolerating).toBe(1);
    expect(staleOf([entry({ file: NEW })])).toEqual(['no-match']);
  });

  it('leaves entries of unmeasured files unjudged on a narrowed run', () => {
    const report = summary(
      [
        entry({ file: NEW }),
        entry({ file: ROUTER, revisitBy: '2026-11-25' }),
        entry({ file: 'docs/outside.ts' }),
      ],
      { measureSurface: false, runDay: '2026-11-26' },
    );

    expect(report).toMatchObject({ tolerating: 0, unjudged: 3, stale: [], expired: [] });
  });

  it('judges entries of measured files on a narrowed run', () => {
    const report = summary([entry(), entry({ original: 'gone' }), entry({ file: NEW })], {
      measureSurface: false,
    });

    expect(report).toMatchObject({ tolerating: 1, unjudged: 1 });
    expect(report.stale.map(({ why }) => why)).toEqual(['no-match']);
  });

  it('judges the entries of the named files of a File score run', () => {
    const report = summary([entry(), entry({ file: NEW })], { scope: 'file', measureSurface: false });

    expect(report).toMatchObject({ tolerating: 1, unjudged: 1, stale: [] });
  });

  it('judges nothing of a narrowed run that measured no file', () => {
    expect(summary([entry()], { measureSurface: false }, {})).toMatchObject({
      tolerating: 0,
      unjudged: 1,
      stale: [],
      expired: [],
    });
  });

  it('is invalid for two entries matching a mutant even when one is expired', () => {
    const report = toleranceReport(files, diff, [entry(), entry({ revisitBy: '2026-11-24' })]);

    expect(report.state).toBe('invalid');
  });

  it('renders the tolerating count, with no list when nothing is stale or expired', () => {
    const markdown = renderChangeReport(toleranceReport(files, diff, [entry()]));

    expect(markdown).toContain('### Register of tolerated mutants');
    expect(markdown).toContain('1 entry tolerates a mutant. A stale or expired entry excuses nothing from the verdict.');
    expect(markdown).not.toContain('#### Stale');
    expect(markdown).not.toContain('#### Expired');
    expect(markdown).not.toContain('unjudged');
    expect(renderChangeReport(toleranceReport(files, diff, []))).toContain(
      '0 entries tolerate a mutant.',
    );
  });

  it('renders each stale and expired entry with its reason', () => {
    const markdown = renderChangeReport(
      toleranceReport(files, diff, [
        entry({ original: 'gone' }),
        entry({ file: 'docs/outside.ts' }),
        entry({ file: NEW, revisitBy: '2026-11-24' }),
      ]),
    );

    expect(markdown).toContain('#### Stale');
    expect(markdown).toContain(`- \`${OLD}\` StringLiteral replacing \`gone\` with \`""\`: no mutant matches it.`);
    expect(markdown).toContain(
      "- `docs/outside.ts` StringLiteral replacing `'a message'` with `\"\"`: its file is outside the `mutate` patterns.",
    );
    expect(markdown).toContain('#### Expired');
    expect(markdown).toContain(
      `- \`${NEW}\` StringLiteral replacing \`'a message'\` with \`""\`: revisit by 2026-11-24 has passed, so it tolerates nothing.`,
    );
  });

  it('renders every other stale reason', () => {
    const twice = { [OLD]: [survivor(5), survivor(6)] };
    const killed = { [OLD]: [survivor(5, { status: 'Killed' })] };

    expect(renderChangeReport(toleranceReport(twice, diff, [entry()]))).toContain(
      'it matches more than one mutant of its file.',
    );
    expect(renderChangeReport(toleranceReport(killed, diff, [entry()]))).toContain(
      'it matches a mutant that is not Survived.',
    );
  });

  it('renders how many entries a narrowed run left unjudged', () => {
    const narrowed = { measureSurface: false };
    const one = renderChangeReport(toleranceReport(files, diff, [entry({ file: NEW })], narrowed));
    const two = renderChangeReport(
      toleranceReport(files, diff, [entry({ file: NEW }), entry({ file: ROUTER })], narrowed),
    );

    expect(one).toContain('1 entry is unjudged: its file was not measured by this run.');
    expect(two).toContain('2 entries are unjudged: their files were not measured by this run.');
  });

  it('shows no register summary in an invalid report', () => {
    const invalid = renderChangeReport(toleranceReport(files, diff, [], { register: undefined }));

    expect(invalid).not.toContain('Register of tolerated mutants');
  });

  it('is stored in the machine-readable report', () => {
    const json = JSON.parse(
      JSON.stringify(toleranceReport(files, diff, [entry({ original: 'gone' })])),
    ) as { register: { stale: readonly unknown[] } };

    expect(json.register.stale[0]).toMatchObject({ file: OLD, why: 'no-match' });
  });
});

describe('an invalid register', () => {
  const files = { [OLD]: [survivor(5)] };
  const diff = modified(OLD, [5, 1]);
  const invalid = (register: string | undefined): string =>
    invalidReason(toleranceReport(files, diff, [], { register }));
  const invalidEntries = (...entries: readonly Record<string, unknown>[]): string =>
    invalidReason(toleranceReport(files, diff, entries));

  it('is reported when the file is missing', () => {
    expect(invalid(undefined)).toContain('is missing');
  });

  it('is reported when the file is not JSON', () => {
    expect(invalid('[{')).toContain('is not valid JSON');
  });

  it('is reported when the file is not an array of entries', () => {
    expect(invalid('{"entries": []}')).toContain('is not an array');
    expect(invalid('null')).toContain('is not an array');
  });

  it('is reported for an entry that is not an object', () => {
    expect(invalid('["x"]')).toContain('entry 1');
  });

  it('is reported for each missing field, naming it', () => {
    for (const field of ['file', 'mutator', 'original', 'replacement', 'reason', 'recorded', 'revisitBy']) {
      expect(invalidEntries(without(field))).toContain(`\`${field}\``);
    }
  });

  it('is reported for a field that is not a string', () => {
    expect(invalidEntries(entry({ file: 3 }))).toContain('`file`');
  });

  it('is reported for a field beyond the seven', () => {
    expect(invalidEntries(entry({ approver: 'me' }))).toContain('`approver`');
  });

  it('is reported for an empty original', () => {
    expect(invalidEntries(entry({ original: '' }))).toContain('empty `original`');
  });

  it('is reported for an empty or blank reason', () => {
    expect(invalidEntries(entry({ reason: '' }))).toContain('empty `reason`');
    expect(invalidEntries(entry({ reason: '   ' }))).toContain('empty `reason`');
  });

  it('is reported for a malformed or impossible date', () => {
    for (const bad of ['2026-1-24', '24-11-2026', '2026-13-01', '2026-02-30', 'tomorrow']) {
      expect(invalidEntries(entry({ recorded: bad }))).toContain('`recorded`');
      expect(invalidEntries(entry({ revisitBy: bad }))).toContain('`revisitBy`');
    }
  });

  it('is reported for a revisit day before the recorded day', () => {
    expect(invalidEntries(entry({ revisitBy: '2026-11-23' }))).toContain('before');
  });

  it('accepts a revisit day on the recorded day and on the last day of six months', () => {
    expect(complete(toleranceReport(files, diff, [entry({ revisitBy: '2026-11-24' })])).files).toHaveLength(1);
    expect(complete(toleranceReport(files, diff, [entry({ revisitBy: '2027-05-24' })])).files).toHaveLength(1);
  });

  it('is reported for a revisit day more than six months after the recorded day', () => {
    expect(invalidEntries(entry({ revisitBy: '2027-05-25' }))).toContain('more than six months');
  });

  it('measures six calendar months, clamping a short month and crossing a year', () => {
    const clamped = entry({ recorded: '2026-08-31', revisitBy: '2027-02-28' });
    const past = entry({ recorded: '2026-08-31', revisitBy: '2027-03-01' });
    const crossing = entry({ recorded: '2026-12-31', revisitBy: '2027-06-30' });
    const over = entry({ recorded: '2026-12-31', revisitBy: '2027-07-01' });

    expect(complete(toleranceReport(files, diff, [clamped])).files).toHaveLength(1);
    expect(invalidEntries(past)).toContain('more than six months');
    expect(complete(toleranceReport(files, diff, [crossing])).files).toHaveLength(1);
    expect(invalidEntries(over)).toContain('more than six months');
  });

  it('is reported when two entries match the same mutant', () => {
    expect(invalidEntries(entry(), entry({ reason: 'Another reason.' }))).toContain(
      'two entries of the register match the same mutant',
    );
  });

  it('is not reported for two entries that match different mutants', () => {
    const two = { [OLD]: [survivor(5), survivor(6, { original: "'other'" })] };
    const report = toleranceReport(two, modified(OLD, [5, 2]), [entry(), entry({ original: "'other'" })]);

    expect(complete(report).files[0]?.tolerated).toHaveLength(2);
  });

  it('is reported even when the doubly matched mutant lies outside the change', () => {
    const far = { [OLD]: [survivor(50)] };

    expect(toleranceReport(far, diff, [entry(), entry()]).state).toBe('invalid');
  });

  it('names the cause in the rendered report, with no score, and says the step fails', () => {
    const markdown = renderChangeReport(toleranceReport(files, diff, [], { register: undefined }));

    expect(markdown).toContain('## Change score');
    expect(markdown).toContain('**Invalid:** the register tolerated-mutants.json is missing.');
    expect(markdown).toContain('the step fails');
    expect(markdown).not.toContain('**Change score:**');
  });

  it('says File score for a File score run', () => {
    const markdown = renderChangeReport(
      toleranceReport(files, diff, [], { register: undefined, scope: 'file', measureSurface: false }),
    );

    expect(markdown).toContain('## File score');
    expect(markdown).not.toContain('whole-surface');
  });

  it('reports an incomplete Stryker run before a register it cannot check', () => {
    const report = toleranceReport(files, diff, [], { report: undefined, register: undefined });

    expect(report.state).toBe('incomplete');
  });
});

describe('a Stryker report that cannot give a mutant its identity', () => {
  const diff = created(NEW, 1);
  const withMutant = (change: (m: Record<string, unknown>) => void, source: unknown = 'x'): string => {
    const mutantResult: Record<string, unknown> = {
      id: '0',
      mutatorName: 'StringLiteral',
      replacement: '""',
      status: 'Survived',
      location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
    };
    change(mutantResult);
    return JSON.stringify({ files: { [NEW]: { source, mutants: [mutantResult] } } });
  };
  const stateOf = (report: string): string =>
    buildChangeReport({ ...NO_TOLERANCE, report, diff, mutate: MUTATE, elapsedMs: 1 }).state;

  it('is complete when every mutant has its replacement and every file its source', () => {
    expect(stateOf(withMutant(() => undefined))).toBe('complete');
  });

  it('is incomplete when a mutant has no replacement', () => {
    expect(stateOf(withMutant((m) => delete m['replacement']))).toBe('incomplete');
    expect(stateOf(withMutant((m) => (m['replacement'] = 3)))).toBe('incomplete');
  });

  it('is incomplete when a file has no source', () => {
    expect(stateOf(withMutant(() => undefined, null))).toBe('incomplete');
    expect(stateOf(withMutant(() => undefined, 3))).toBe('incomplete');
  });
});

describe('the register of the repository', () => {
  const register = readFileSync(path.join(REPO_ROOT, TOLERATED_REGISTER), 'utf8');

  it('is valid, whatever the mutants', () => {
    expect(toleranceReport({}, '', [], { register }).state).toBe('complete');
  });
});

type Regression = NonNullable<Extract<ChangeReport, { state: 'complete' }>['regression']>;

type Options = { readonly diff?: string; readonly register?: string; readonly report?: string };

const BASE_COMMIT = 'a1b2c3d4';

const baselineOf = (
  files: Record<string, readonly Mutant[]>,
  rest: {
    readonly tests?: Record<string, string>;
    readonly distance?: number;
    readonly mutate?: readonly string[];
    readonly renames?: string;
  } = {},
): BaselineInput => ({
  found: true,
  report: strykerReport(files, rest.tests),
  commit: BASE_COMMIT,
  distance: rest.distance ?? 2,
  mutate: rest.mutate ?? MUTATE,
  renames: rest.renames ?? '',
});

const compare = (
  head: Record<string, readonly Mutant[]>,
  baseline: BaselineInput | undefined,
  rest: Options = {},
): ChangeReport =>
  buildChangeReport({
    register: rest.register ?? '[]',
    runDay: RUN_DAY,
    report: rest.report ?? strykerReport(head),
    diff: rest.diff ?? '',
    mutate: MUTATE,
    ...(baseline === undefined ? {} : { baseline }),
    elapsedMs: 1,
  });

const regressionOf = (
  head: Record<string, readonly Mutant[]>,
  baseline: BaselineInput | undefined,
  rest: Options = {},
): Regression => {
  const { regression } = complete(compare(head, baseline, rest));
  if (regression === undefined) throw new Error('expected a regression section');
  return regression;
};

const located = (regression: Regression): readonly string[] => {
  if (regression.state === 'no-baseline') throw new Error('expected a comparison');
  return regression.groups.flatMap((group) =>
    group.locations.map((place) => `${group.file}:${String(place.line)}:${place.status}`),
  );
};

const tolerating = (file: string, original: string, replacement: string): string =>
  JSON.stringify([
    {
      file,
      mutator: 'ConditionalExpression',
      original,
      replacement,
      reason: 'equivalent mutant',
      recorded: '2026-11-01',
      revisitBy: '2026-12-31',
    },
  ]);

const at = (status: Status, line: number, original = 'a > b', rest: Partial<Mutant> = {}): Mutant =>
  mutant(status, line, { original, ...rest });

describe('the regression against the Baseline', () => {
  it('adds no regression section when no Baseline is given', () => {
    const report = compare({ [OLD]: [at('Killed', 1)] }, undefined);

    expect(complete(report).regression).toBeUndefined();
    expect(renderChangeReport(report)).not.toContain('Regressed mutants');
  });

  it.each([
    ['Killed', 'Survived', true],
    ['Killed', 'NoCoverage', true],
    ['Timeout', 'Survived', true],
    ['Timeout', 'NoCoverage', true],
    ['Killed', 'Killed', false],
    ['Killed', 'Timeout', false],
    ['Timeout', 'Killed', false],
    ['Survived', 'Survived', false],
    ['NoCoverage', 'Survived', false],
    ['Survived', 'Killed', false],
    ['Killed', 'CompileError', false],
    ['Killed', 'RuntimeError', false],
    ['Killed', 'Ignored', false],
    ['CompileError', 'Survived', false],
    ['RuntimeError', 'Survived', false],
    ['Ignored', 'Survived', false],
  ] as const)('treats %s in the Baseline and %s now as regressed: %s', (was, now, flagged) => {
    const regression = regressionOf({ [OLD]: [at(now, 5)] }, baselineOf({ [OLD]: [at(was, 5)] }));

    expect(regression.state).toBe(flagged ? 'regressed' : 'none');
    expect(regression).toMatchObject({ regressed: flagged ? 1 : 0 });
  });

  it('flags a mutant on a pull request that changes only tests, with no Changed mutant', () => {
    const report = complete(
      compare({ [OLD]: [at('Survived', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] }), {
        diff: modified('packages/core/src/ledger/domain/entry.test.ts', [1, 1]),
      }),
    );

    expect(report.change.mutants).toBe(0);
    expect(report.regression).toMatchObject({ state: 'regressed', regressed: 1 });
  });

  it('flags a mutant in a file the pull request never touched', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 5)], [NEW]: [at('Killed', 1)] },
      baselineOf({ [OLD]: [at('Killed', 5)], [NEW]: [at('Killed', 1)] }),
      { diff: modified(NEW, [1, 1]) },
    );

    expect(located(regression)).toEqual([`${OLD}:5:Survived`]);
  });

  it('never flags a mutant new in the head, or gone from it', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 5, 'c > d')] },
      baselineOf({ [OLD]: [at('Killed', 5, 'a > b')] }),
    );

    expect(regression).toMatchObject({ state: 'none', matched: 0, unmatched: 2, ambiguous: 0 });
  });

  it('leaves a mutant whose source text was edited unmatched, never flagged', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 5, 'a >= b')] },
      baselineOf({ [OLD]: [at('Killed', 5, 'a > b')] }),
    );

    expect(regression).toMatchObject({ state: 'none', unmatched: 2 });
  });

  it('leaves a mutant of another mutator or replacement unmatched', () => {
    const base = baselineOf({ [OLD]: [at('Killed', 5)] });
    const otherMutator = regressionOf(
      { [OLD]: [at('Survived', 5, 'a > b', { mutator: 'EqualityOperator' })] },
      base,
    );
    const otherReplacement = regressionOf(
      { [OLD]: [at('Survived', 5, 'a > b', { replacement: 'false' })] },
      base,
    );

    expect(otherMutator).toMatchObject({ state: 'none', unmatched: 2 });
    expect(otherReplacement).toMatchObject({ state: 'none', unmatched: 2 });
  });

  it('counts a group only the Baseline holds as unmatched, never flagged', () => {
    const regression = regressionOf(
      { [OLD]: [at('Killed', 5, 'x')] },
      baselineOf({ [OLD]: [at('Killed', 5, 'x'), at('Killed', 6, 'y'), at('Killed', 7, 'y')] }),
    );

    expect(regression).toMatchObject({ state: 'none', matched: 1, unmatched: 2 });
  });

  it('leaves a mutant of a file absent from the Baseline unmatched', () => {
    const regression = regressionOf({ [NEW]: [at('Survived', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] }));

    expect(regression).toMatchObject({ state: 'none', unmatched: 2 });
  });

  it('keeps a match when unrelated lines move above the mutant', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 25)] },
      baselineOf({ [OLD]: [at('Killed', 5)] }),
    );

    expect(regression).toMatchObject({ state: 'regressed', matched: 1 });
    expect(located(regression)).toEqual([`${OLD}:25:Survived`]);
  });

  it('follows a pure rename and flags a mutant that lost detection', () => {
    const regression = regressionOf(
      { [NEW]: [at('Survived', 5)] },
      baselineOf({ [OLD]: [at('Killed', 5)] }, { renames: renamed(OLD, NEW) }),
    );

    expect(regression).toMatchObject({ state: 'regressed', matched: 1, unmatched: 0 });
    expect(located(regression)).toEqual([`${NEW}:5:Survived`]);
  });

  it('follows a file moved to another folder and flags its regressed mutant', () => {
    const moved = 'packages/core/src/ledger/application/entry.ts';
    const regression = regressionOf(
      { [moved]: [at('NoCoverage', 12)] },
      baselineOf({ [OLD]: [at('Timeout', 5)] }, { renames: renamed(OLD, moved, [12, 1]) }),
    );

    expect(located(regression)).toEqual([`${moved}:12:NoCoverage`]);
  });

  it('reads a renamed file whose mutants kept detection as none regressed', () => {
    const regression = regressionOf(
      { [NEW]: [at('Killed', 5)] },
      baselineOf({ [OLD]: [at('Killed', 5)] }, { renames: renamed(OLD, NEW) }),
    );

    expect(regression).toMatchObject({ state: 'none', matched: 1, unmatched: 0 });
  });

  it('matches the unedited mutants of a renamed and edited file and leaves its edited ones unmatched', () => {
    const regression = regressionOf(
      { [NEW]: [at('Survived', 5, 'a > b'), at('Survived', 9, 'c >= d')] },
      baselineOf(
        { [OLD]: [at('Killed', 5, 'a > b'), at('Killed', 9, 'c > d')] },
        { renames: renamed(OLD, NEW, [9, 1]) },
      ),
    );

    expect(regression).toMatchObject({ state: 'regressed', regressed: 1, matched: 1, unmatched: 2 });
    expect(located(regression)).toEqual([`${NEW}:5:Survived`]);
  });

  it('leaves a file unmatched when the diff does not rename it', () => {
    const regression = regressionOf(
      { [NEW]: [at('Survived', 5)] },
      baselineOf({ [OLD]: [at('Killed', 5)] }, { renames: modified(OLD, [1, 1]) }),
    );

    expect(regression).toMatchObject({ state: 'none', unmatched: 2 });
  });

  it('flags a group by its shortfall and lists every undetected location of the group', () => {
    const regression = regressionOf(
      { [OLD]: [at('Killed', 3), at('Survived', 8), at('NoCoverage', 20)] },
      baselineOf({ [OLD]: [at('Killed', 3), at('Killed', 7), at('Killed', 19)] }),
    );

    expect(regression).toMatchObject({ state: 'regressed', regressed: 2, matched: 0, ambiguous: 3 });
    expect(located(regression)).toEqual([`${OLD}:8:Survived`, `${OLD}:20:NoCoverage`]);
  });

  it('flags nothing for a group detected as often as the Baseline, wherever the survivors moved', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 3), at('Killed', 8)] },
      baselineOf({ [OLD]: [at('Killed', 3), at('Survived', 7)] }),
    );

    expect(regression).toMatchObject({ state: 'none', regressed: 0, ambiguous: 2 });
  });

  it('flags nothing for a group that detects more than the Baseline did', () => {
    const regression = regressionOf(
      { [OLD]: [at('Killed', 3), at('Killed', 8)] },
      baselineOf({ [OLD]: [at('Killed', 3), at('Survived', 7)] }),
    );

    expect(regression.state).toBe('none');
  });

  it('counts a group that shrank only by the mutants still undetected', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 3)] },
      baselineOf({ [OLD]: [at('Killed', 3), at('Killed', 7), at('Killed', 9)] }),
    );

    expect(regression).toMatchObject({ state: 'regressed', regressed: 1 });
  });

  it('leaves errors and ignored mutants out of both sides of a group', () => {
    const regression = regressionOf(
      { [OLD]: [at('CompileError', 3), at('Survived', 8)] },
      baselineOf({ [OLD]: [at('Killed', 7), at('Ignored', 9)] }),
    );

    expect(regression).toMatchObject({ state: 'regressed', regressed: 1, matched: 1, ambiguous: 0 });
  });

  it('counts matched, ambiguous and unmatched mutants, unmatched from either side', () => {
    const regression = regressionOf(
      {
        [OLD]: [at('Killed', 1, 'x'), at('Killed', 2, 'y'), at('Killed', 3, 'y'), at('Killed', 4, 'z')],
      },
      baselineOf({
        [OLD]: [at('Killed', 1, 'x'), at('Killed', 2, 'y'), at('Killed', 3, 'y'), at('Killed', 4, 'w')],
      }),
    );

    expect(regression).toMatchObject({ matched: 1, ambiguous: 2, unmatched: 2 });
  });

  it('flags a tolerated Regressed mutant with its register entry, counting it all the same', () => {
    const report = complete(
      compare({ [OLD]: [at('Survived', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] }), {
        register: tolerating(OLD, 'a > b', 'true'),
      }),
    );

    expect(report.regression).toMatchObject({
      state: 'regressed',
      regressed: 1,
      groups: [{ locations: [{ tolerated: { reason: 'equivalent mutant', revisitBy: '2026-12-31' } }] }],
    });
    expect(report.untriaged).toBe(0);
    expect(renderChangeReport(report)).toContain('tolerated: equivalent mutant Revisit by 2026-12-31.');
  });

  it('shows the Baseline commit, the distance, the statuses and the tests that killed the mutant, an unknown test as its raw id', () => {
    const report = compare(
      { [OLD]: [at('Survived', 5)] },
      baselineOf(
        { [OLD]: [at('Killed', 5, 'a > b', { killedBy: ['2', '1', '9'] })] },
        { tests: { '1': 'entry rejects a debit', '2': 'entry rejects a credit' }, distance: 3 },
      ),
    );

    expect(complete(report).regression).toMatchObject({
      commit: BASE_COMMIT,
      distance: 3,
      groups: [
        {
          mutator: 'ConditionalExpression',
          original: 'a > b',
          replacement: 'true',
          baselineStatuses: ['Killed'],
          killedBy: ['9', 'entry rejects a credit', 'entry rejects a debit'],
          locations: [{ line: 5, status: 'Survived' }],
        },
      ],
    });
    const markdown = renderChangeReport(report);
    expect(markdown).toContain(BASE_COMMIT);
    expect(markdown).toContain('3 commits before the merge base');
    expect(markdown).toContain('Baseline Killed');
    expect(markdown).toContain(`\`${OLD}:5:3\` Survived`);
    expect(markdown).toContain(
      'Killed in the Baseline by: `9`, `entry rejects a credit`, `entry rejects a debit`',
    );
  });

  it('names a Timeout Baseline, which no test killed, with no killing test', () => {
    const regression = regressionOf({ [OLD]: [at('NoCoverage', 5)] }, baselineOf({ [OLD]: [at('Timeout', 5)] }));

    expect(regression).toMatchObject({ groups: [{ baselineStatuses: ['Timeout'], killedBy: [] }] });
  });

  it('orders entries by file then by location', () => {
    const regression = regressionOf(
      { [OLD]: [at('Survived', 9, 'q'), at('Survived', 2, 'r')], [NEW]: [at('Survived', 1)] },
      baselineOf({ [OLD]: [at('Killed', 9, 'q'), at('Killed', 2, 'r')], [NEW]: [at('Killed', 1)] }),
    );

    expect(located(regression)).toEqual([`${NEW}:1:Survived`, `${OLD}:2:Survived`, `${OLD}:9:Survived`]);
  });

  it('places the section after the Change score and before the register summary', () => {
    const markdown = renderChangeReport(
      compare({ [OLD]: [at('Survived', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] }), {
        diff: created(OLD, 6),
      }),
    );

    const score = markdown.indexOf('**Change score:**');
    const section = markdown.indexOf('### Regressed mutants');
    const register = markdown.indexOf('### Register of tolerated mutants');
    expect(score).toBeGreaterThan(-1);
    expect(section).toBeGreaterThan(score);
    expect(register).toBeGreaterThan(section);
  });

  it('renders none as no regressions, with the counts', () => {
    const markdown = renderChangeReport(
      compare({ [OLD]: [at('Killed', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] })),
    );

    expect(markdown).toContain('**Regressed:** none.');
    expect(markdown).toContain('1 matched, 0 unmatched and 0 ambiguous');
  });

  it('writes the section into the machine-readable report', () => {
    const report = compare({ [OLD]: [at('Survived', 5)] }, baselineOf({ [OLD]: [at('Killed', 5)] }));

    expect(JSON.parse(JSON.stringify(report))).toMatchObject({
      regression: { state: 'regressed', regressed: 1, commit: BASE_COMMIT, distance: 2, matched: 1 },
    });
  });

  it('changes no score, count or register verdict', () => {
    const head = { [OLD]: [at('Survived', 5), at('Killed', 6, 'k')] };
    const without = complete(compare(head, undefined, { diff: created(OLD, 6) }));
    const withBaseline = complete(
      compare(head, baselineOf({ [OLD]: [at('Killed', 5)] }), { diff: created(OLD, 6) }),
    );

    const withoutBaselineFields = (report: typeof withBaseline) => ({
      ...report,
      regression: undefined,
      modules: report.modules && {
        ...report.modules,
        baseline: undefined,
        modules: report.modules.modules.map((row) => ({ ...row, change: undefined })),
      },
    });

    expect(withoutBaselineFields(withBaseline)).toEqual(withoutBaselineFields(without));
  });
});

describe('a comparison with no usable Baseline', () => {
  const head = { [OLD]: [at('Survived', 5)] };
  const found = (report: string | undefined, mutate: readonly string[] = MUTATE): BaselineInput => ({
    found: true,
    report,
    commit: BASE_COMMIT,
    distance: 1,
    mutate,
    renames: '',
  });

  it.each([
    ['not-found', 'the history of `main` ends before any commit with a report'],
    ['too-far-back', 'no commit within 50 of the merge base has a report'],
    ['artifact-missing', 'has expired or is missing'],
  ] as const)('reads %s as no baseline, never as none regressed', (reason, words) => {
    const report = compare(head, { found: false, reason });

    expect(complete(report).regression).toEqual({ state: 'no-baseline', reason });
    const markdown = renderChangeReport(report);
    expect(markdown).toContain('**No baseline:**');
    expect(markdown).toContain(words);
    expect(markdown).not.toContain('**Regressed:** none');
  });

  it('reads a found commit with no report text as an expired or missing artifact', () => {
    expect(regressionOf(head, found(undefined))).toEqual({ state: 'no-baseline', reason: 'artifact-missing' });
  });

  it.each([
    ['unparseable text', 'not json'],
    ['no files', '{"nothing":1}'],
    ['a mutant that never ran', strykerReport({ [OLD]: [at('Pending', 5)] })],
    ['a file without a source', JSON.stringify({ files: { [OLD]: { mutants: [] } } })],
    [
      'a mutant without a replacement',
      JSON.stringify({
        files: {
          [OLD]: {
            source: 'abc',
            mutants: [
              {
                status: 'Killed',
                mutatorName: 'X',
                location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
              },
            ],
          },
        },
      }),
    ],
  ])('reads a Baseline report with %s as unusable', (_name, report) => {
    expect(regressionOf(head, found(report))).toMatchObject({ state: 'no-baseline', reason: 'unusable' });
    expect(renderChangeReport(compare(head, found(report)))).toContain(
      '**No baseline:** the report of the Baseline commit is unusable: ',
    );
  });

  it('reads a Baseline measured under other mutate patterns as no baseline', () => {
    const regression = regressionOf(
      head,
      baselineOf({ [OLD]: [at('Killed', 5)] }, { mutate: [...MUTATE, 'extra/**/*.ts'] }),
    );

    expect(regression).toEqual({ state: 'no-baseline', reason: 'different-mutate' });
    expect(
      renderChangeReport(compare(head, baselineOf({ [OLD]: [at('Killed', 5)] }, { mutate: MUTATE.slice(1) }))),
    ).toContain('different `mutate` patterns');
  });

  it('has no regression section when the head report is incomplete', () => {
    const report = compare(head, baselineOf({ [OLD]: [at('Killed', 5)] }), {
      report: strykerReport({ [OLD]: [at('Pending', 5)] }),
    });

    expect(report.state).toBe('incomplete');
    expect('regression' in report).toBe(false);
    expect(renderChangeReport(report)).not.toContain('Regressed mutants');
  });

  it('has no regression section when the register is invalid', () => {
    const report = compare(head, baselineOf({ [OLD]: [at('Killed', 5)] }), { register: 'not json' });

    expect(report.state).toBe('invalid');
    expect('regression' in report).toBe(false);
  });
});

describe('selecting the Baseline', () => {
  const history = (length: number): readonly string[] =>
    Array.from({ length }, (_, index) => `c${String(index)}`);

  it('takes the merge base itself at distance 0', () => {
    expect(selectBaseline(history(10), new Set(['c0', 'c3']))).toEqual({
      found: true,
      commit: 'c0',
      distance: 0,
    });
  });

  it('takes the nearest ancestor with a report', () => {
    expect(selectBaseline(history(10), new Set(['c4', 'c7']))).toEqual({
      found: true,
      commit: 'c4',
      distance: 4,
    });
  });

  it('ignores a commit with a report that is no ancestor', () => {
    expect(selectBaseline(history(10), new Set(['elsewhere', 'c2']))).toEqual({
      found: true,
      commit: 'c2',
      distance: 2,
    });
  });

  it('takes a commit exactly 50 back', () => {
    expect(selectBaseline(history(80), new Set(['c50']))).toEqual({
      found: true,
      commit: 'c50',
      distance: 50,
    });
  });

  it('reports a commit 51 back as too far back', () => {
    expect(selectBaseline(history(80), new Set(['c51']))).toEqual({ found: false, reason: 'too-far-back' });
  });

  it('reports too far back when the window is exhausted and history goes on', () => {
    expect(selectBaseline(history(52), new Set())).toEqual({ found: false, reason: 'too-far-back' });
  });

  it('reports not found when the history ends within the window with no report', () => {
    expect(selectBaseline(history(51), new Set())).toEqual({ found: false, reason: 'not-found' });
    expect(selectBaseline(history(3), new Set(['other']))).toEqual({ found: false, reason: 'not-found' });
  });

  it('reports not found for an empty history', () => {
    expect(selectBaseline([], new Set(['c0']))).toEqual({ found: false, reason: 'not-found' });
  });
});

describe('the Module score', () => {
  const ENTRIES_DOMAIN = 'packages/core/src/entries/domain/posting.ts';
  const ENTRIES_DOMAIN_OTHER = 'packages/core/src/entries/domain/balance.ts';
  const ENTRIES_APPLICATION = 'packages/core/src/entries/application/post-entry.ts';
  const SETTINGS_DOMAIN = 'packages/core/src/settings/domain/language.ts';
  const FUTURE_DOMAIN = 'packages/core/src/budgets/domain/limit.ts';
  const CONTRACTS = 'packages/contracts/src/money.ts';
  const UI = 'packages/ui/src/format.ts';
  const SERVER = 'apps/web/server/session.ts';
  const COMPONENTS = 'apps/web/components/entry/amount.ts';

  type Rest = {
    readonly diff?: string;
    readonly baseline?: BaselineInput;
    readonly register?: string;
    readonly push?: boolean;
  };

  const reportOf = (files: Record<string, readonly Mutant[]>, rest: Rest = {}): ChangeReport =>
    buildChangeReport({
      register: rest.register ?? '[]',
      runDay: RUN_DAY,
      report: strykerReport(files),
      diff: rest.diff ?? '',
      mutate: MUTATE,
      ...(rest.baseline === undefined ? {} : { baseline: rest.baseline }),
      ...(rest.push === undefined ? {} : { push: rest.push }),
      elapsedMs: 1,
    });

  const modulesOf = (files: Record<string, readonly Mutant[]>, rest: Rest = {}) => {
    const { modules } = complete(reportOf(files, rest));
    if (modules === undefined) throw new Error('expected a Module report');
    return modules;
  };

  const row = (modules: ReturnType<typeof modulesOf>, name: string) => {
    const found = modules.modules.find(({ module }) => module === name);
    if (found === undefined) throw new Error(`no Module ${name}`);
    return found;
  };

  const names = (modules: ReturnType<typeof modulesOf>): readonly string[] =>
    modules.modules.map(({ module }) => module);

  const markdownOf = (files: Record<string, readonly Mutant[]>, rest: Rest = {}): string =>
    renderChangeReport(reportOf(files, rest));

  describe('grouping', () => {
    it('makes one Module of each layer of each feature of the core package', () => {
      const modules = modulesOf({
        [ENTRIES_DOMAIN]: many(1, 'Killed'),
        [ENTRIES_DOMAIN_OTHER]: many(1, 'Killed'),
        [ENTRIES_APPLICATION]: many(1, 'Killed'),
        [SETTINGS_DOMAIN]: many(1, 'Killed'),
      });

      expect(names(modules)).toEqual([
        'core/entries/application',
        'core/entries/domain',
        'core/settings/domain',
      ]);
      expect(row(modules, 'core/entries/domain').counts.killed).toBe(2);
    });

    it('makes one Module of each other root of the surface whole', () => {
      const modules = modulesOf({
        [CONTRACTS]: many(1, 'Killed'),
        'packages/contracts/src/nested/deep/id.ts': many(1, 'Killed'),
        [UI]: many(1, 'Killed'),
        [SERVER]: many(1, 'Killed'),
        'apps/web/server/nested/other.ts': many(1, 'Killed'),
        [COMPONENTS]: many(1, 'Killed'),
      });

      expect(names(modules)).toEqual([
        'apps/web/components',
        'apps/web/server',
        'packages/contracts/src',
        'packages/ui/src',
      ]);
      expect(row(modules, 'packages/contracts/src').counts.killed).toBe(2);
      expect(row(modules, 'apps/web/server').counts.killed).toBe(2);
    });

    it('turns a new feature directory into a Module with no configuration', () => {
      const modules = modulesOf({ [FUTURE_DOMAIN]: many(1, 'Killed') });

      expect(names(modules)).toEqual(['core/budgets/domain']);
    });

    it('leaves out a Module whose files hold no mutant', () => {
      const modules = modulesOf({ [ENTRIES_DOMAIN]: [], [SETTINGS_DOMAIN]: many(1, 'Killed') });

      expect(names(modules)).toEqual(['core/settings/domain']);
    });

    it('lists the Modules in name order', () => {
      const modules = modulesOf({
        [UI]: many(1, 'Killed'),
        [SETTINGS_DOMAIN]: many(1, 'Killed'),
        [ENTRIES_DOMAIN]: many(1, 'Killed'),
      });

      expect(names(modules)).toEqual(['core/entries/domain', 'core/settings/domain', 'packages/ui/src']);
    });
  });

  describe('counts and score', () => {
    it('counts every status, and scores as the Change score does with errors and ignored outside the denominator', () => {
      const modules = modulesOf({
        [ENTRIES_DOMAIN]: [
          ...many(60, 'Killed'),
          ...many(10, 'Timeout'),
          ...many(4, 'Survived'),
          ...many(1, 'NoCoverage'),
          ...many(3, 'CompileError'),
          ...many(2, 'RuntimeError'),
          ...many(7, 'Ignored'),
        ],
      });

      expect(row(modules, 'core/entries/domain')).toMatchObject({
        counts: { killed: 60, timeout: 10, survived: 4, noCoverage: 1, errors: 5, ignored: 7 },
        score: 93.33,
        smallSample: false,
        belowTarget: false,
      });
    });

    it('scores the same as a Change score over the same mutants', () => {
      const mutants = [...many(70, 'Killed'), ...many(14, 'Survived'), ...many(6, 'Ignored')];
      const report = complete(
        buildChangeReport({
          ...NO_TOLERANCE,
          report: strykerReport({ [SETTINGS_DOMAIN]: mutants }),
          diff: created(SETTINGS_DOMAIN, 1),
          mutate: MUTATE,
          elapsedMs: 1,
        }),
      );

      expect(report.modules?.modules.map(({ score }) => score)).toEqual([report.change.score]);
    });

    it('counts a tolerated survivor as survived in the score, and shows it apart', () => {
      const mutants = [
        ...many(18, 'Killed'),
        at('Survived', 5, 'a > b'),
        at('Survived', 6, 'c > d'),
      ];
      const modules = modulesOf(
        { [SETTINGS_DOMAIN]: mutants },
        { register: tolerating(SETTINGS_DOMAIN, 'a > b', 'true') },
      );

      expect(row(modules, 'core/settings/domain')).toMatchObject({
        counts: { survived: 2 },
        tolerated: 1,
        untriaged: 1,
        score: 90,
      });
    });
  });

  describe('the target', () => {
    it('marks a Module below 90 with at least 20 counted mutants', () => {
      const modules = modulesOf({
        [SETTINGS_DOMAIN]: [...many(56, 'Killed'), ...many(14, 'Survived')],
      });

      expect(row(modules, 'core/settings/domain')).toMatchObject({
        score: 80,
        smallSample: false,
        belowTarget: true,
      });
      expect(markdownOf({ [SETTINGS_DOMAIN]: [...many(56, 'Killed'), ...many(14, 'Survived')] })).toContain(
        '**80.00%, below 90%**',
      );
    });

    it('does not mark a Module at exactly 90', () => {
      const modules = modulesOf({ [SETTINGS_DOMAIN]: [...many(18, 'Killed'), ...many(2, 'Survived')] });

      expect(row(modules, 'core/settings/domain')).toMatchObject({ score: 90, belowTarget: false });
    });

    it('judges a Module with fewer than 20 counted mutants by raw counts, never by its percentage', () => {
      const mutants = [...many(10, 'Killed'), ...many(9, 'Survived'), ...many(40, 'Ignored')];
      const modules = modulesOf({ [SETTINGS_DOMAIN]: mutants });

      expect(row(modules, 'core/settings/domain')).toMatchObject({
        smallSample: true,
        belowTarget: false,
        untriaged: 9,
      });
      const markdown = markdownOf({ [SETTINGS_DOMAIN]: mutants });
      expect(markdown).toContain('9 untriaged, fewer than 20 counted');
      expect(markdown.slice(markdown.indexOf('## Module score'))).not.toContain('52.63%');
    });

    it('treats a Module with nothing counted as a small sample', () => {
      const modules = modulesOf({ [SETTINGS_DOMAIN]: many(3, 'Ignored') });

      expect(row(modules, 'core/settings/domain')).toMatchObject({
        score: null,
        smallSample: true,
        untriaged: 0,
      });
    });
  });

  describe('the change from the Baseline', () => {
    const head = { [SETTINGS_DOMAIN]: [...many(17, 'Killed'), ...many(3, 'Survived')] };
    const before = { [SETTINGS_DOMAIN]: [...many(16, 'Killed'), ...many(4, 'Survived')] };

    it('shows the change in points from the Baseline', () => {
      const modules = modulesOf(head, { baseline: baselineOf(before) });

      expect(modules.baseline).toMatchObject({ state: 'compared', commit: BASE_COMMIT, distance: 2 });
      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'delta', points: 5 });
    });

    it('shows a worse Module as a negative change', () => {
      const modules = modulesOf(before, { baseline: baselineOf(head) });

      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'delta', points: -5 });
      expect(markdownOf(before, { baseline: baselineOf(head) })).toContain('| -5.00 |');
    });

    it('shows no change as zero, never as an absence', () => {
      const modules = modulesOf(head, { baseline: baselineOf(head) });

      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'delta', points: 0 });
    });

    it('marks a Module the Baseline did not have as new', () => {
      const modules = modulesOf(
        { ...head, [FUTURE_DOMAIN]: many(20, 'Killed') },
        { baseline: baselineOf(head) },
      );

      expect(row(modules, 'core/budgets/domain').change).toEqual({ state: 'new' });
    });

    it('shows no change for a Module with no score on either side', () => {
      const modules = modulesOf(
        { [SETTINGS_DOMAIN]: many(3, 'Ignored') },
        { baseline: baselineOf(before) },
      );

      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'unscored' });
    });

    it('follows a renamed file into its new Module', () => {
      const from = 'packages/core/src/settings/domain/lang.ts';
      const modules = modulesOf(
        { [SETTINGS_DOMAIN]: [...many(17, 'Killed'), ...many(3, 'Survived')] },
        {
          baseline: baselineOf({ [from]: [...many(16, 'Killed'), ...many(4, 'Survived')] }, {
            renames: renamed(from, SETTINGS_DOMAIN),
          }),
          diff: renamed(from, SETTINGS_DOMAIN),
        },
      );

      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'delta', points: 5 });
    });

    it('states that there is no Baseline, never reading it as no change', () => {
      const modules = modulesOf(head);
      const markdown = markdownOf(head);

      expect(modules.baseline.state).toBe('no-baseline');
      expect(row(modules, 'core/settings/domain').change).toBeUndefined();
      expect(markdown).toContain('**No baseline:**');
      expect(markdown).toContain('| no Baseline |');
      expect(markdown).not.toContain('| 0.00 |');
    });

    it.each([
      [{ found: false, reason: 'not-found' }, 'not-found'],
      [{ found: false, reason: 'too-far-back' }, 'too-far-back'],
      [{ found: true, report: undefined, commit: BASE_COMMIT, distance: 1, mutate: MUTATE, renames: '' }, 'artifact-missing'],
      [{ found: true, report: '{', commit: BASE_COMMIT, distance: 1, mutate: MUTATE, renames: '' }, 'unusable'],
      [{ found: true, report: strykerReport(before), commit: BASE_COMMIT, distance: 1, mutate: ['x'], renames: '' }, 'different-mutate'],
    ] as const)('gives the reason when the Baseline is unusable: %#', (baseline, reason) => {
      const modules = modulesOf(head, { baseline });

      expect(modules.baseline).toMatchObject({ state: 'no-baseline', reason });
      expect(row(modules, 'core/settings/domain').change).toBeUndefined();
    });
  });

  describe('the Modules a pull request changes', () => {
    const files = {
      [ENTRIES_DOMAIN]: many(1, 'Killed'),
      [SETTINGS_DOMAIN]: many(1, 'Killed'),
      [UI]: many(1, 'Killed'),
    };

    const changedOf = (diff: string, push = false): readonly string[] =>
      modulesOf(files, { diff, push })
        .modules.filter(({ changed }) => changed)
        .map(({ module }) => module);

    it('marks the Module of a modified file', () => {
      expect(changedOf(modified(SETTINGS_DOMAIN, [1, 1]))).toEqual(['core/settings/domain']);
    });

    it('marks the Module of a created file', () => {
      expect(changedOf(created(UI, 3))).toEqual(['packages/ui/src']);
    });

    it('marks the Module a file was renamed from, and the one it moved to', () => {
      expect(changedOf(renamed(ENTRIES_DOMAIN, SETTINGS_DOMAIN))).toEqual([
        'core/entries/domain',
        'core/settings/domain',
      ]);
    });

    it('marks the Module of a deleted file, though no mutant of it remains', () => {
      const gone = 'packages/core/src/entries/domain/old.ts';
      expect(changedOf(deleted(gone, 4))).toEqual(['core/entries/domain']);
    });

    it('marks no Module for a file outside the surface', () => {
      expect(changedOf(modified('packages/core/src/entries/domain/posting.test.ts', [1, 1]))).toEqual([]);
      expect(changedOf(modified('docs/GLOSSARY.md', [1, 1]))).toEqual([]);
    });

    it('opens the changed Modules and collapses every other', () => {
      const markdown = markdownOf(files, { diff: modified(SETTINGS_DOMAIN, [1, 1]) });
      const changed = markdown.indexOf('### Changed Modules');
      const others = markdown.indexOf('<summary>Other Modules (2)</summary>');

      expect(changed).toBeGreaterThan(-1);
      expect(others).toBeGreaterThan(changed);
      expect(markdown.slice(changed, others)).toContain('`core/settings/domain`');
      expect(markdown.slice(changed, others)).not.toContain('`core/entries/domain`');
      expect(markdown.slice(others)).toContain('`core/entries/domain`');
      expect(markdown.slice(others)).toContain('`packages/ui/src`');
      expect(markdown).toContain('</details>');
    });

    it('says so when no changed Module holds a mutant', () => {
      const markdown = markdownOf(files, { diff: modified('docs/GLOSSARY.md', [1, 1]) });

      expect(markdown).toContain('No Module this change touches holds a mutant.');
      expect(markdown).toContain('<summary>Other Modules (3)</summary>');
    });

    it('shows the whole table, collapsing nothing, on a push to main', () => {
      const markdown = markdownOf(files, { push: true });

      expect(markdown).toContain('### All Modules');
      expect(markdown).not.toContain('<details>');
      for (const name of ['core/entries/domain', 'core/settings/domain', 'packages/ui/src']) {
        expect(markdown).toContain(`\`${name}\``);
      }
    });

    it('keeps the Module results in the machine-readable report', () => {
      const report = buildChangeReport({
        ...NO_TOLERANCE,
        report: strykerReport(files),
        diff: '',
        mutate: MUTATE,
        push: true,
        elapsedMs: 1,
      });

      expect(JSON.parse(JSON.stringify(report))).toMatchObject({
        modules: {
          target: 90,
          modules: expect.arrayContaining([
            expect.objectContaining({ module: 'core/entries/domain', counts: expect.objectContaining({ killed: 1 }) as unknown }),
          ]) as unknown,
        },
      });
    });
  });

  describe('a push to main', () => {
    const files = { [SETTINGS_DOMAIN]: [...many(10, 'Killed'), ...many(10, 'Survived')] };

    it('speaks of no pull request and states no Change score', () => {
      const markdown = markdownOf(files, { push: true });

      expect(markdown).not.toMatch(/pull request/i);
      expect(markdown).not.toContain('Change score');
      expect(markdown).not.toContain('Regressed');
      expect(markdown).toContain('**Whole-surface score:** 50.00% of 20 mutants');
    });

    it('still reports the register and the whole Module table', () => {
      const markdown = markdownOf(files, { push: true });

      expect(markdown).toContain('### Register of tolerated mutants');
      expect(markdown).toContain('### All Modules');
    });

    it('names no Change score when the run is incomplete or invalid', () => {
      const incomplete = renderChangeReport(buildChangeReport({ ...NO_TOLERANCE, report: undefined, diff: '', mutate: MUTATE, push: true, elapsedMs: 1 }));
      const invalid = renderChangeReport(buildChangeReport({ register: '{', runDay: RUN_DAY, report: strykerReport(files), diff: '', mutate: MUTATE, push: true, elapsedMs: 1 }));

      for (const markdown of [incomplete, invalid]) {
        expect(markdown).not.toContain('Change score');
        expect(markdown).toContain('There is no whole-surface score for this run');
      }
    });

    it('shows each Module change from the Baseline, and states the Baseline commit', () => {
      const before = { [SETTINGS_DOMAIN]: [...many(8, 'Killed'), ...many(12, 'Survived')] };
      const markdown = markdownOf(files, { push: true, baseline: baselineOf(before, { distance: 0 }) });
      const modules = modulesOf(files, { push: true, baseline: baselineOf(before) });

      expect(row(modules, 'core/settings/domain').change).toEqual({ state: 'delta', points: 10 });
      expect(markdown).toContain('| +10.00 |');
      expect(markdown).toContain(`Baseline: \`${BASE_COMMIT}\` on \`main\`, 1 commit before this one.`);
    });

    it('states that no earlier report exists, never reading it as no change', () => {
      const markdown = markdownOf(files, { push: true, baseline: { found: false, reason: 'not-found' } });

      expect(markdown).toContain('**No baseline:** the history of `main` ends before any commit with a report');
      expect(markdown).toContain('| no Baseline |');
    });

    it('words a Baseline that is too far back for the first parent, not the merge base', () => {
      const push = markdownOf(files, { push: true, baseline: { found: false, reason: 'too-far-back' } });
      const pullRequest = markdownOf(files, { baseline: { found: false, reason: 'too-far-back' } });

      expect(push).toContain('no commit within 50 of the first parent has a report');
      expect(push).not.toContain('merge base');
      expect(pullRequest).toContain('no commit within 50 of the merge base has a report');
    });

    it('states a failed Baseline lookup with its reason, and still reports the Modules', () => {
      const lookup: BaselineInput = {
        found: false,
        reason: 'lookup-failed',
        detail: 'GITHUB_REPOSITORY is not set',
      };
      const markdown = markdownOf(files, { push: true, baseline: lookup });

      expect(markdown).toContain(
        '**No baseline:** looking for the Baseline failed: GITHUB_REPOSITORY is not set. No change is shown',
      );
      expect(markdown).toContain('| no Baseline |');
      expect(markdown).toContain('### All Modules');
      expect(modulesOf(files, { push: true, baseline: lookup }).baseline).toMatchObject({
        state: 'no-baseline',
        reason: 'lookup-failed',
      });
    });

    it('compares no mutant outcomes, so reports no Regressed mutants', () => {
      const before = { [SETTINGS_DOMAIN]: many(20, 'Killed') };
      const report = complete(reportOf(files, { push: true, baseline: baselineOf(before) }));

      expect(report.regression).toBeUndefined();
      expect(renderChangeReport(report)).not.toContain('Regressed');
    });

    it('leaves a pull request with its Regressed mutants and its Baseline wording', () => {
      const before = { [SETTINGS_DOMAIN]: many(20, 'Killed') };
      const report = complete(reportOf(files, { baseline: baselineOf(before) }));

      expect(report.regression).toMatchObject({ state: 'regressed', regressed: 10 });
      expect(renderChangeReport(report)).toContain('2 commits before the merge base.');
    });

    it('leaves the pull request report with its Change score', () => {
      expect(markdownOf(files)).toContain('**Change score:**');
    });
  });

  describe('a run without a whole-surface measure', () => {
    const local = (files: Record<string, readonly Mutant[]>) =>
      buildChangeReport({
        ...NO_TOLERANCE,
        measureSurface: false,
        report: strykerReport(files),
        diff: created(SETTINGS_DOMAIN, 1),
        mutate: MUTATE,
        elapsedMs: 1,
      });

    it('reports no Module score, only that it comes from a full run', () => {
      const report = local({ [SETTINGS_DOMAIN]: many(25, 'Killed') });
      const markdown = renderChangeReport(report);

      expect(complete(report).modules).toBeUndefined();
      expect(markdown).toContain('Module scores come only from a full run');
      expect(markdown).not.toContain('## Module score');
    });

    it('says so for an incomplete local run too', () => {
      const markdown = renderChangeReport(
        buildChangeReport({
          ...NO_TOLERANCE,
          measureSurface: false,
          report: undefined,
          diff: '',
          mutate: MUTATE,
          elapsedMs: 1,
        }),
      );

      expect(markdown).toContain('Module scores come only from a full run');
    });

    it('prints no such line for a full run', () => {
      const markdown = markdownOf({ [SETTINGS_DOMAIN]: many(25, 'Killed') });

      expect(markdown).not.toContain('come only from a full run');
    });
  });

  describe('an incomplete run', () => {
    it('reports the Module table as incomplete, never as scores', () => {
      const markdown = renderChangeReport(
        buildChangeReport({
          ...NO_TOLERANCE,
          report: undefined,
          diff: '',
          mutate: MUTATE,
          elapsedMs: 1,
        }),
      );

      expect(markdown).toContain('## Module score');
      expect(markdown).toContain('There is no Module score for this run');
      expect(markdown).not.toContain('| Module |');
    });

    it('reports the Module table as incomplete when a mutant was never run', () => {
      const pending = strykerReport({ [SETTINGS_DOMAIN]: [mutant('Pending', 1)] });
      const report = buildChangeReport({ ...NO_TOLERANCE, report: pending, diff: '', mutate: MUTATE, elapsedMs: 1 });

      expect(report.state).toBe('incomplete');
      expect(renderChangeReport(report)).toContain('There is no Module score for this run');
    });
  });

  describe('advisory only', () => {
    it('leaves the Change score, the whole-surface score and the state unchanged when a Module is low', () => {
      const files = { [SETTINGS_DOMAIN]: [...many(10, 'Killed'), ...many(10, 'Survived')] };
      const report = complete(
        buildChangeReport({
          ...NO_TOLERANCE,
          report: strykerReport(files),
          diff: created(SETTINGS_DOMAIN, 1),
          mutate: MUTATE,
          elapsedMs: 1,
        }),
      );

      expect(report.change.score).toBe(50);
      expect(report.surface?.score).toBe(50);
      expect(markdownOf(files)).toContain('Advisory: a low Module score fails nothing');
    });
  });
});

describe('the verdict on a Change score', () => {
  const FILE = OLD;
  const diff = created(FILE, 30);
  const killed = (count: number): readonly Mutant[] => many(count, 'Killed', 1);
  const survivors = (count: number, status: Status = 'Survived'): readonly Mutant[] =>
    Array.from({ length: count }, (_, i) => mutant(status, 2 + i));

  const judged = (mutants: readonly Mutant[], extra: Partial<Parameters<typeof buildChangeReport>[0]> = {}) =>
    toleranceReport({ [FILE]: mutants }, diff, [], extra);

  const verdict = (report: ChangeReport) => {
    const found = verdictOf(report);
    if (found === undefined) throw new Error('expected a verdict');
    return found;
  };

  it('passes 1 untriaged of 20 scored, which is 5% exactly', () => {
    expect(verdict(judged([...killed(19), ...survivors(1)]))).toEqual({
      state: 'passed',
      untriaged: 1,
      scored: 20,
      limit: 1,
      smallSample: false,
    });
  });

  it('fails 2 untriaged of 21 scored, just over 5%', () => {
    expect(verdict(judged([...killed(19), ...survivors(2)]))).toMatchObject({
      state: 'failed',
      untriaged: 2,
      scored: 21,
      limit: 1,
    });
  });

  it('judges from raw counts, never from the rounded score', () => {
    const report = judged([...killed(379), ...survivors(21)]);
    expect(complete(report).change.score).toBe(94.75);
    expect(verdict(report).state).toBe('failed');
    const edge = judged([...killed(380), ...survivors(20)]);
    expect(complete(edge).change.score).toBe(95);
    expect(verdict(edge).state).toBe('passed');
  });

  it('fails one untriaged of 19 scored and passes one of 20 scored', () => {
    expect(verdict(judged([...killed(18), ...survivors(1)]))).toMatchObject({ state: 'failed', limit: 0 });
    expect(verdict(judged([...killed(19), ...survivors(1)])).state).toBe('passed');
  });

  it('counts a no-coverage mutant as untriaged', () => {
    expect(verdict(judged([...killed(5), ...survivors(1, 'NoCoverage')])).state).toBe('failed');
  });

  it('passes when every mutant is killed', () => {
    expect(verdict(judged(killed(3))).state).toBe('passed');
  });

  it('passes when nothing is scored because there is no Changed mutant', () => {
    expect(verdict(judged([])).state).toBe('not-applicable');
    expect(exitCodeOf(judged([]))).toBe(0);
  });

  it('passes when nothing is scored because every mutant is an error or ignored', () => {
    const report = judged([mutant('CompileError', 2), mutant('RuntimeError', 3), mutant('Ignored', 4)]);
    expect(verdict(report)).toMatchObject({ state: 'not-applicable', scored: 0 });
    expect(exitCodeOf(report)).toBe(0);
  });

  describe('with a register', () => {
    const one = [survivor(2)];
    const failing = (entries: readonly Record<string, unknown>[], extra = {}) =>
      toleranceReport({ [FILE]: [...one, mutant('Killed', 3)] }, diff, entries, extra);

    it('fails the survivor of a small change with no entry', () => {
      expect(verdict(failing([])).state).toBe('failed');
    });

    it('passes once a live entry tolerates the survivor, with the score unchanged', () => {
      const bare = failing([]);
      const tolerated = failing([entry()]);
      expect(verdict(tolerated)).toMatchObject({ state: 'passed', untriaged: 0, scored: 2 });
      expect(complete(tolerated).change).toEqual(complete(bare).change);
      expect(complete(tolerated).change.score).toBe(50);
    });

    it('fails again when the entry has expired', () => {
      const report = failing([entry({ revisitBy: '2026-11-24' })], { runDay: '2026-11-25' });
      expect(verdict(report).state).toBe('failed');
    });

    it('fails when the entry is stale', () => {
      expect(verdict(failing([entry({ original: "'other'" })])).state).toBe('failed');
    });

    it('excuses nothing for a no-coverage mutant', () => {
      const report = toleranceReport(
        { [FILE]: [mutant('NoCoverage', 2, { mutator: 'StringLiteral', original: TEXT, replacement: BLANK }), mutant('Killed', 3)] },
        diff,
        [entry()],
      );
      expect(verdict(report).state).toBe('failed');
    });
  });

  it('carries no verdict for a File score', () => {
    const named = buildChangeReport({
      ...NO_TOLERANCE,
      scope: 'file',
      measureSurface: false,
      report: strykerReport({ [FILE]: [...killed(1), ...survivors(5)] }),
      diff: created(FILE, 30),
      mutate: MUTATE,
      elapsedMs: 1,
    });
    expect(verdictOf(named)).toBeUndefined();
    expect(exitCodeOf(named)).toBe(0);
    const markdown = renderChangeReport(named);
    expect(markdown).not.toContain('Verdict');
    expect(markdown).toContain('A stale or expired entry fails nothing.');
    expect(markdown).not.toContain('excuses nothing from the verdict');
  });

  it('carries no verdict for a push to main', () => {
    const pushed = judged([...killed(1), ...survivors(5)], { push: true, diff: '' });
    expect(verdictOf(pushed)).toBeUndefined();
    expect(exitCodeOf(pushed)).toBe(0);
    const markdown = renderChangeReport(pushed);
    expect(markdown).toContain('A stale or expired entry fails nothing.');
    expect(markdown).not.toContain('Verdict');
    expect(markdown).not.toContain('excuses nothing from the verdict');
  });

  it('renders the verdict, the untriaged count, the scored count and the limit', () => {
    const markdown = renderChangeReport(judged([...killed(19), ...survivors(2)]));
    expect(markdown).toContain('**Verdict:** failed. 2 untriaged of 21 scored, against a limit of 1 (5% of the scored');
    const small = renderChangeReport(judged([...killed(4), ...survivors(1)]));
    expect(small).toContain('**Verdict:** failed. 1 untriaged of 5 scored, against a limit of 0 (none allowed below 20 scored)');
  });

  it('renders a not-applicable verdict when no Changed mutant is scored', () => {
    const none = '**Verdict:** not applicable: no Changed mutant is scored, so nothing is untriaged.';
    expect(renderChangeReport(judged([]))).toContain(none);
    const unscored = judged([mutant('CompileError', 2), mutant('RuntimeError', 3), mutant('Ignored', 4)]);
    expect(renderChangeReport(unscored)).toContain(none);
  });

  it('keeps Regressed mutants and Module scores advisory', () => {
    const named = (status: Status): Record<string, readonly Mutant[]> => ({
      [FILE]: [
        ...Array.from({ length: 19 }, (_, i) => at('Killed', 1 + i, `a${String(i)} > b`)),
        at(status, 25, 'x > y'),
      ],
    });
    const report = buildChangeReport({
      ...NO_TOLERANCE,
      report: strykerReport(named('Survived')),
      baseline: baselineOf(named('Killed')),
      diff,
      mutate: MUTATE,
      elapsedMs: 1,
    });
    const markdown = renderChangeReport(report);
    expect(verdict(report).state).toBe('passed');
    expect(markdown).toContain('### Regressed mutants');
    expect(markdown).toContain('A Regressed mutant is advisory');
    expect(markdown).toContain('Advisory: a low Module score fails nothing');
    expect(exitCodeOf(report)).toBe(0);
  });

  describe('the exit code', () => {
    const bad = judged([...killed(1), ...survivors(1)]);
    const incomplete = buildChangeReport({ ...NO_TOLERANCE, report: 'not json', diff, mutate: MUTATE, elapsedMs: 1 });
    const invalid = buildChangeReport({
      report: strykerReport({ [FILE]: killed(1) }),
      register: 'not json',
      runDay: RUN_DAY,
      diff,
      mutate: MUTATE,
      elapsedMs: 1,
    });

    it('fails on a failed verdict', () => {
      expect(exitCodeOf(bad)).toBe(1);
    });

    it('passes a passing verdict', () => {
      const good = judged(killed(3));
      expect(exitCodeOf(good)).toBe(0);
    });

    it('fails on an incomplete report', () => {
      expect(incomplete.state).toBe('incomplete');
      expect(exitCodeOf(incomplete)).toBe(1);
    });

    const onPush = (report: string | undefined, register: string): ChangeReport =>
      buildChangeReport({ report, register, runDay: RUN_DAY, diff: '', mutate: MUTATE, push: true, elapsedMs: 1 });

    it('leaves a push to main passing on an incomplete report', () => {
      const pushed = onPush('not json', '[]');
      expect(pushed.state).toBe('incomplete');
      expect(exitCodeOf(pushed)).toBe(0);
    });

    it('fails on an invalid register', () => {
      expect(invalid.state).toBe('invalid');
      expect(exitCodeOf(invalid)).toBe(1);
    });

    it('fails a push to main on an invalid register', () => {
      const pushed = onPush(strykerReport({ [FILE]: killed(1) }), 'not json');
      expect(pushed.state).toBe('invalid');
      expect(exitCodeOf(pushed)).toBe(1);
    });
  });
});
