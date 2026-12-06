import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  compareTests,
  findLivenessProblems,
  livenessWorkers,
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
