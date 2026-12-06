import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  compareTests,
  findUnionProblems,
  findLivenessProblems,
  livenessWorkers,
  parseShard,
  shardOptionsFromEnv,
  type ReportSuite,
  type LivenessReport,
  type ReportError,
  type ReportResult,
  type ReportSpec,
  runAgainstEmptyPage,
} from '../verify-e2e-liveness';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the E2E liveness worker count', () => {
  it('is four when none is set and the configured number otherwise', () => {
    expect(livenessWorkers({})).toBe(4);
    expect(livenessWorkers({ E2E_LIVENESS_WORKERS: '2' })).toBe(2);
  });

  it.each(['abc', '0', '-1', '1.5'])('refuses "%s" before starting anything', async (value) => {
    vi.stubEnv('E2E_LIVENESS_WORKERS', value);

    await expect(runAgainstEmptyPage('/nonexistent')).rejects.toThrow(/E2E_LIVENESS_WORKERS/);
  });
});

const ROOT = '/repo/e2e';

const atLine = (line: number, message = 'Error: expect(locator).toBeVisible() failed'): ReportError => ({
  message,
  location: { file: `${ROOT}/health.spec.ts`, line },
});

const failedAt = (line: number): ReportResult => ({ status: 'failed', errors: [atLine(line)] });

const neverLaunched: ReportResult = {
  status: 'failed',
  errors: [{ message: "Error: browserType.launch: Executable doesn't exist at /ms-playwright/chromium" }],
};

const spec = (
  title: string,
  line: number,
  status: string,
  ...results: readonly ReportResult[]
): ReportSpec => ({
  title,
  file: 'health.spec.ts',
  line,
  column: 5,
  tests: [{ status, results }],
});

const report = (
  specs: readonly ReportSpec[],
  extra: Partial<LivenessReport> = {},
): LivenessReport => ({
  config: { rootDir: ROOT },
  errors: [],
  suites: [{ specs, suites: [] }],
  ...extra,
});

const alive = report([
  spec('renders pipeline health', 17, 'unexpected', failedAt(21)),
  spec('re-checks health', 37, 'unexpected', {
    status: 'timedOut',
    errors: [{ message: 'Test timeout of 30000ms exceeded.' }, atLine(41)],
  }),
  spec('serves the health procedure', 48, 'unexpected', failedAt(51)),
]);

describe('the E2E liveness rule', () => {
  it('passes a suite in which every spec failed on a line of its own', () => {
    expect(findLivenessProblems(alive, 3)).toEqual([]);
  });

  it('fails a spec that passed against an empty page, naming it', () => {
    const problems = findLivenessProblems(
      report([
        spec('renders pipeline health', 17, 'unexpected', failedAt(21)),
        spec('opens the home page', 30, 'expected', { status: 'passed', errors: [] }),
      ]),
      2,
    );
    expect(problems).toEqual([
      'passed against an empty page, so it asserts nothing the app provides: health.spec.ts:30 opens the home page',
    ]);
  });

  it('fails a skipped spec, which asserts nothing while it stays skipped', () => {
    expect(
      findLivenessProblems(report([spec('re-checks health', 37, 'skipped')]), 1),
    ).toEqual(['was skipped, so it asserts nothing: health.spec.ts:37 re-checks health']);
  });

  it('fails a spec that only passed on a retry', () => {
    expect(
      findLivenessProblems(
        report([spec('re-checks health', 37, 'flaky', failedAt(41), { status: 'passed', errors: [] })]),
        1,
      ),
    ).toEqual([
      'passed against an empty page, so it asserts nothing the app provides: health.spec.ts:37 re-checks health',
    ]);
  });

  it('fails specs that failed before reaching a line of the spec', () => {
    const problems = findLivenessProblems(
      report([
        spec('renders pipeline health', 17, 'unexpected', neverLaunched),
        spec('serves the health procedure', 48, 'unexpected', failedAt(51)),
      ]),
      1,
    );
    expect(problems).toEqual([
      'failed outside the spec, so its own assertions never ran: health.spec.ts:17 renders pipeline health',
      "  Error: browserType.launch: Executable doesn't exist at /ms-playwright/chromium",
    ]);
  });

  it('counts an error in a helper under the spec directory as the spec failing', () => {
    const helper: ReportResult = {
      status: 'failed',
      errors: [{ message: 'Error: timed out', location: { file: `${ROOT}/support/login.ts`, line: 4 } }],
    };
    expect(findLivenessProblems(report([spec('signs in', 9, 'unexpected', helper)]), 1)).toEqual([]);
  });

  it('does not mistake a sibling directory with the same prefix for the spec directory', () => {
    const sibling: ReportResult = {
      status: 'failed',
      errors: [{ message: 'Error: boom', location: { file: '/repo/e2e-support/login.ts', line: 4 } }],
    };
    expect(findLivenessProblems(report([spec('signs in', 9, 'unexpected', sibling)]), 1)).toEqual([
      'failed outside the spec, so its own assertions never ran: health.spec.ts:9 signs in',
      '  Error: boom',
    ]);
  });

  it('judges every attempt, not only the first', () => {
    expect(
      findLivenessProblems(
        report([spec('re-checks health', 37, 'unexpected', failedAt(41), neverLaunched)]),
        1,
      ),
    ).not.toEqual([]);
  });

  it('strips terminal colours from the message it quotes', () => {
    const coloured: ReportResult = {
      status: 'failed',
      errors: [{ message: '\u001b[31mTest timeout of 30000ms exceeded.\u001b[39m\nmore detail' }],
    };
    expect(findLivenessProblems(report([spec('re-checks health', 37, 'unexpected', coloured)]), 1)).toEqual([
      'failed outside the spec, so its own assertions never ran: health.spec.ts:37 re-checks health',
      '  Test timeout of 30000ms exceeded.',
    ]);
  });

  it('finds specs inside describe blocks', () => {
    const nested: LivenessReport = {
      ...alive,
      suites: [
        {
          specs: [],
          suites: [
            {
              specs: [spec('opens the home page', 30, 'expected', { status: 'passed', errors: [] })],
            },
          ],
        },
      ],
    };
    expect(findLivenessProblems(nested, 1)).toEqual([
      'passed against an empty page, so it asserts nothing the app provides: health.spec.ts:30 opens the home page',
    ]);
  });
});

describe('a run that proves nothing', () => {
  it('fails a run with no specs, because nothing was shown to fail', () => {
    expect(findLivenessProblems(report([]), 1)).toEqual([
      'no specs ran, so none was shown to fail. Check testDir in playwright.config.ts.',
    ]);
  });

  it('fails a run that Playwright itself reported errors for, and quotes them', () => {
    expect(
      findLivenessProblems(report([], { errors: [{ message: 'Error: No tests found' }] }), 0),
    ).toEqual([
      'Playwright reported an error outside any spec:',
      '  Error: No tests found',
      'no specs ran, so none was shown to fail. Check testDir in playwright.config.ts.',
      'the empty page was never requested, so the specs did not run against it.',
    ]);
  });

  it('fails a run in which the empty page was never requested', () => {
    expect(findLivenessProblems(alive, 0)).toEqual([
      'the empty page was never requested, so the specs did not run against it.',
    ]);
  });
});

type CaseOptions = { readonly line?: number; readonly column?: number; readonly projects?: readonly string[] };

const testCase = (
  title: string,
  { line = 10, column = 5, projects = ['chromium'] }: CaseOptions = {},
): ReportSpec => ({
  title,
  file: 'health.spec.ts',
  line,
  column,
  tests: projects.map((projectName) => ({ projectName, status: 'unexpected', results: [] })),
});

const suitesOf = (...specs: readonly ReportSpec[]): readonly ReportSuite[] => [{ specs, suites: [] }];

const identityOf = (title: string, line: number, column: number, project: string): string =>
  JSON.stringify(['health.spec.ts', line, column, [title], project]);

describe('comparing collected tests with executed tests', () => {
  const collected = suitesOf(testCase('a', { line: 10 }), testCase('b', { line: 20 }));

  it('reports no difference between identical reports', () => {
    expect(compareTests(collected, collected)).toEqual({ missing: [], extra: [] });
  });

  it('reports a case that did not run as missing', () => {
    const executed = suitesOf(testCase('a', { line: 10 }));

    expect(compareTests(collected, executed)).toEqual({
      missing: [{ identity: identityOf('b', 20, 5, 'chromium'), count: 1 }],
      extra: [],
    });
  });

  it('reports a case that was not collected as extra', () => {
    const executed = suitesOf(
      testCase('a', { line: 10 }),
      testCase('b', { line: 20 }),
      testCase('c', { line: 30 }),
    );

    expect(compareTests(collected, executed)).toEqual({
      missing: [],
      extra: [{ identity: identityOf('c', 30, 5, 'chromium'), count: 1 }],
    });
  });

  it('reports a case that ran twice as extra with its surplus count', () => {
    const executed = suitesOf(
      testCase('a', { line: 10 }),
      testCase('a', { line: 10 }),
      testCase('b', { line: 20 }),
    );

    expect(compareTests(collected, executed)).toEqual({
      missing: [],
      extra: [{ identity: identityOf('a', 10, 5, 'chromium'), count: 1 }],
    });
  });

  it('tells apart two cases declared on one line', () => {
    const both = suitesOf(testCase('a', { column: 3 }), testCase('b', { column: 40 }));
    const onlyFirst = suitesOf(testCase('a', { column: 3 }));

    expect(compareTests(both, onlyFirst).missing).toEqual([
      { identity: identityOf('b', 10, 40, 'chromium'), count: 1 },
    ]);
  });

  it('reports a parameterised case run once instead of twice as missing once', () => {
    const twice = suitesOf(testCase('a', { line: 10 }), testCase('a', { line: 10 }));
    const once = suitesOf(testCase('a', { line: 10 }));

    expect(compareTests(twice, once)).toEqual({
      missing: [{ identity: identityOf('a', 10, 5, 'chromium'), count: 1 }],
      extra: [],
    });
  });

  it('tells apart the same spec in a different project', () => {
    const chromium = suitesOf(testCase('a', { projects: ['chromium'] }));
    const webkit = suitesOf(testCase('a', { projects: ['mobile-webkit'] }));

    expect(compareTests(chromium, webkit)).toEqual({
      missing: [{ identity: identityOf('a', 10, 5, 'chromium'), count: 1 }],
      extra: [{ identity: identityOf('a', 10, 5, 'mobile-webkit'), count: 1 }],
    });
  });

  it('counts a case in one project and not in another', () => {
    const both = suitesOf(testCase('a', { projects: ['chromium', 'mobile-webkit'] }));
    const one = suitesOf(testCase('a', { projects: ['chromium'] }));

    expect(compareTests(both, one).missing).toEqual([
      { identity: identityOf('a', 10, 5, 'mobile-webkit'), count: 1 },
    ]);
  });

  it('tells apart the same title under different describe blocks', () => {
    const nested = (title: string): ReportSuite[] => [
      { title, specs: [], suites: [{ title: 'inner', specs: [testCase('a')], suites: [] }] },
    ];

    const comparison = compareTests(nested('one'), nested('two'));

    expect(comparison.missing).toEqual([
      { identity: JSON.stringify(['health.spec.ts', 10, 5, ['one', 'inner', 'a'], 'chromium']), count: 1 },
    ]);
    expect(comparison.extra).toHaveLength(1);
  });
});

describe('the E2E liveness shard setting', () => {
  it('accepts a shard i/N', () => {
    expect(parseShard('2/4')).toEqual({ index: 2, total: 4 });
    expect(parseShard('4/4')).toEqual({ index: 4, total: 4 });
  });

  it.each(['0/2', '3/2', '1', 'a/b', '1/0', '1/2/3', '', '1e0/2', '0x1/2', ' 1/2', '1/2 '])('refuses "%s"', (value) => {
    expect(() => parseShard(value)).toThrow(/E2E_LIVENESS_SHARD/);
  });

  it('reads the shard and the evidence file from the environment', () => {
    expect(
      shardOptionsFromEnv({ E2E_LIVENESS_SHARD: '1/2', E2E_LIVENESS_EVIDENCE: '/out/shard-1.json' }),
    ).toEqual({ shard: { index: 1, total: 2 }, evidenceFile: '/out/shard-1.json' });
  });

  it('runs unsharded and writes no evidence when neither is set', () => {
    expect(shardOptionsFromEnv({})).toEqual({});
    expect(shardOptionsFromEnv({ E2E_LIVENESS_SHARD: '', E2E_LIVENESS_EVIDENCE: '' })).toEqual({});
  });
});

describe('the E2E liveness union decision', () => {
  const first = spec('first', 10, 'unexpected', failedAt(11));
  const second = spec('second', 20, 'unexpected', failedAt(21));
  const third = spec('third', 30, 'unexpected', failedAt(31));
  const inventory = report([first, second, third]).suites;

  const evidence = (name: string, shard: LivenessReport | null, requests = 3) => ({
    name,
    content: JSON.stringify({ requests, report: shard }),
  });
  const shardOne = evidence('shard-1.json', report([first, second]));
  const shardTwo = evidence('shard-2.json', report([third]));

  it('returns no problems for a clean union', () => {
    expect(findUnionProblems(inventory, [shardOne, shardTwo], 2)).toEqual([]);
  });

  it('reports a test missing from the union', () => {
    const problems = findUnionProblems(inventory, [shardOne, evidence('shard-2.json', report([]))], 2);

    expect(problems.join('\n')).toContain('collected but not run by any shard');
    expect(problems.join('\n')).toContain('"third"');
  });

  it('reports an extra test in the union', () => {
    const extra = spec('extra', 40, 'unexpected', failedAt(41));

    const problems = findUnionProblems(
      inventory,
      [shardOne, evidence('shard-2.json', report([third, extra]))],
      2,
    );

    expect(problems).toEqual([expect.stringContaining('"extra"')]);
  });

  it('reports a test run by two shards', () => {
    const problems = findUnionProblems(
      inventory,
      [shardOne, evidence('shard-2.json', report([third, first]))],
      2,
    );

    expect(problems).toEqual([expect.stringContaining('run by more than one shard')]);
    expect(problems.join('\n')).toContain('"first"');
  });

  it('reports a parameterised case run fewer times than collected', () => {
    const twice = report([first, first, second, third]).suites;

    const problems = findUnionProblems(twice, [shardOne, shardTwo], 2);

    expect(problems).toEqual([expect.stringContaining('collected but not run by any shard (1)')]);
  });

  it('reports a passing test in one shard', () => {
    const passing = spec('second', 20, 'expected', { status: 'passed', errors: [] });

    const problems = findUnionProblems(
      inventory,
      [evidence('shard-1.json', report([first, passing])), shardTwo],
      2,
    );

    expect(problems).toEqual([expect.stringMatching(/^shard-1\.json: passed against an empty page/)]);
  });

  it('reports a skipped test in one shard', () => {
    const skipped = spec('second', 20, 'skipped');

    const problems = findUnionProblems(
      inventory,
      [evidence('shard-1.json', report([first, skipped])), shardTwo],
      2,
    );

    expect(problems).toEqual([expect.stringMatching(/^shard-1\.json: was skipped/)]);
  });

  it('reports a shard that never reached the empty page', () => {
    const problems = findUnionProblems(
      inventory,
      [shardOne, evidence('shard-2.json', report([third]), 0)],
      2,
    );

    expect(problems).toEqual([
      'shard-2.json: the empty page was never requested, so the specs did not run against it.',
    ]);
  });

  it('reports a shard that wrote no report', () => {
    const problems = findUnionProblems(inventory, [shardOne, evidence('shard-2.json', null)], 2);

    expect(problems).toContain('shard-2.json: the shard wrote no report.');
  });

  it('reports an unreadable evidence file', () => {
    const problems = findUnionProblems(
      inventory,
      [shardOne, { name: 'shard-2.json', content: undefined }],
      2,
    );

    expect(problems).toContain('shard-2.json: evidence is missing or unreadable.');
  });

  it('reports a truncated evidence file', () => {
    const whole = shardTwo.content;

    const problems = findUnionProblems(
      inventory,
      [shardOne, { name: 'shard-2.json', content: whole.slice(0, whole.length / 2) }],
      2,
    );

    expect(problems).toContain('shard-2.json: evidence is truncated or malformed.');
  });

  it('reports evidence with a negative request count', () => {
    const negative = { name: 'shard-2.json', content: JSON.stringify({ requests: -1, report: report([third]) }) };

    expect(findUnionProblems(inventory, [shardOne, negative], 2)).toContain(
      'shard-2.json: evidence is truncated or malformed.',
    );
  });

  it('reports a report whose suites are not those of a Playwright report instead of throwing', () => {
    const content = JSON.stringify({
      requests: 1,
      report: { config: { rootDir: ROOT }, errors: [], suites: [{}] },
    });

    expect(findUnionProblems(inventory, [shardOne, { name: 'shard-2.json', content }], 2)).toContain(
      'shard-2.json: evidence is truncated or malformed.',
    );
  });

  it.each([
    ['a null error', [null]],
    ['a location whose file is not a string', [{ message: 'x', location: { file: 1, line: 1 } }]],
    ['a location whose line is not a number', [{ message: 'x', location: { file: 'a.ts', line: '1' } }]],
    ['a message that is not a string', [{ message: 5 }]],
  ])('reports an attempt with %s instead of throwing', (_name, errors) => {
    const broken = report([third]);
    const test = { status: 'unexpected', results: [{ status: 'failed', errors }] };
    const content = JSON.stringify({
      requests: 1,
      report: { ...broken, suites: [{ specs: [{ ...third, tests: [test] }], suites: [] }] },
    });

    expect(findUnionProblems(inventory, [shardOne, { name: 'shard-2.json', content }], 2)).toContain(
      'shard-2.json: evidence is truncated or malformed.',
    );
  });

  it('reports an attempt with no status and a top-level error that is not a record', () => {
    const noStatus = report([spec('third', 30, 'unexpected', { errors: [] } as unknown as ReportResult)]);
    const badTop = report([third], { errors: [null] as unknown as LivenessReport['errors'] });

    for (const broken of [noStatus, badTop]) {
      const content = JSON.stringify({ requests: 1, report: broken });
      expect(findUnionProblems(inventory, [shardOne, { name: 'shard-2.json', content }], 2)).toContain(
        'shard-2.json: evidence is truncated or malformed.',
      );
    }
  });

  it.each(['not json', '[]', '{}', 'null', '{"requests":1,"report":{"suites":[]}}', '{"requests":1.5,"report":null}'])(
    'reports misshapen evidence %s',
    (content) => {
      const problems = findUnionProblems(inventory, [shardOne, { name: 'shard-2.json', content }], 2);

      expect(problems).toContain('shard-2.json: evidence is truncated or malformed.');
    },
  );

  it('reports fewer evidence files than shards', () => {
    expect(findUnionProblems(inventory, [shardOne, shardTwo], 3)).toContain(
      'expected evidence from 3 shards, found 2.',
    );
  });

  it('reports more evidence files than shards', () => {
    expect(findUnionProblems(inventory, [shardOne, shardTwo, shardOne], 2)).toContain(
      'expected evidence from 2 shards, found 3.',
    );
  });
});
