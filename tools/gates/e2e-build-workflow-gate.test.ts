import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { playwrightConfigFor } from './playwright-config';
import { REPO_ROOT } from './run-gate';
import {
  asText,
  evaluate,
  field,
  interpolate,
  jobBlock,
  required,
  stepNamed as stepNamedIn,
  stepsOf,
  truthy,
  type Context,
  type Value,
} from './workflow-shape';

const workflow = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'e2e-build.yml'), 'utf8');

const job = workflow.slice(workflow.indexOf('\n  e2e-build:\n'), workflow.indexOf('\n  e2e-build-result:\n'));
const result = jobBlock(workflow, 'e2e-build-result');
const resultSteps = stepsOf(result);
const steps = stepsOf(job);

const stepNamed = (name: string): string => stepNamedIn(steps, name);

const uploads = steps.filter((step) => step.includes('uses: actions/upload-artifact@'));

const EVENTS = {
  'a pull request into main': { github: { event_name: 'pull_request', ref: 'refs/pull/7/merge', base_ref: 'main' } },
  'a pull request into a milestone': {
    github: { event_name: 'pull_request', ref: 'refs/pull/7/merge', base_ref: 'milestone/titles' },
  },
  'a push to main': { github: { event_name: 'push', ref: 'refs/heads/main' } },
  'a push to a milestone': { github: { event_name: 'push', ref: 'refs/heads/milestone/titles' } },
} as const;

type Leg = { readonly suite: string; readonly shard?: number };

const matrixOf = (event: keyof typeof EVENTS): readonly Leg[] =>
  interpolate(required(field(job, 'include'), 'the matrix'), EVENTS[event]) as unknown as readonly Leg[];

const legsOf = (event: keyof typeof EVENTS): readonly string[] => matrixOf(event).map(({ suite }) => suite);

const nameOf = (suite: string, shard?: number): Value =>
  interpolate(required(field(job, 'name'), 'the job name'), { matrix: { suite, shard: shard ?? null } });

const strictOf = (event: keyof typeof EVENTS): boolean =>
  interpolate(required(field(result, 'STRICT'), 'the strict flag'), EVENTS[event]) === true;

const resultNameOf = (event: keyof typeof EVENTS): Value =>
  interpolate(required(field(result, 'name'), 'the result name'), EVENTS[event]);

const resultRuns = (step: string, event: keyof typeof EVENTS, legs: string, markdownOnly = false): boolean => {
  const condition = required(field(step, 'if'), 'a result step condition').replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, '$1');
  return truthy(
    evaluate(condition, {
      env: { STRICT: strictOf(event) ? 'true' : 'false' },
      needs: { classify: { result: 'success', outputs: { markdown_only: markdownOnly ? 'true' : 'false' } }, 'e2e-build': { result: legs } },
    }),
  );
};

const runs = (step: string, suite: string, outcome?: string, github: Context = {}): boolean => {
  const raw = field(step, 'if');
  const condition = raw?.replace(/^\$\{\{\s*([\s\S]*?)\s*\}\}$/, '$1');
  if (condition === undefined) return outcome === undefined || outcome === 'success';
  const status = outcome === undefined || outcome === 'success' ? 'success' : outcome;
  const always = condition.includes('always()');
  if (!always && status !== 'success') return false;
  return truthy(
    evaluate(condition, {
      github,
      matrix: { suite },
      steps: { advisory: { outcome: outcome ?? 'success' } },
    }),
  );
};

describe('the E2E build workflow', () => {
  it('keeps its triggers and its cancellation of superseded runs', () => {
    expect(workflow).toContain(
      "\non:\n  pull_request:\n    branches: [main, 'milestone/**']\n  push:\n    branches: [main, 'milestone/**']\n",
    );
    expect(workflow).toContain('\nconcurrency:\n  group: e2e-build-${{ github.ref }}\n  cancel-in-progress: true\n');
  });

  it.each([['a pull request into main'], ['a push to main']] as const)(
    'runs the whole suite once across four shards, each under a name of its own, and reports it as the required E2E build, on %s',
    (event) => {
      const legs = matrixOf(event);

      expect(legs).toEqual([1, 2, 3, 4].map((shard) => ({ suite: 'strict', shard })));
      expect(legs.map(({ suite, shard }) => nameOf(suite, shard))).toEqual([1, 2, 3, 4].map((shard) => `E2E build (shard ${String(shard)}/4)`));
      expect(resultNameOf(event)).toBe('E2E build');
    },
  );

  it('splits a milestone push into the existing and Feature groups, each under a name of its own', () => {
    const legs = legsOf('a push to a milestone');
    const names = legs.map((suite) => nameOf(suite));

    expect(legs).toEqual(['existing', 'feature']);
    expect(names).toEqual(['E2E build (advisory, existing specs)', 'E2E build (advisory, Feature specs)']);
    expect(names).not.toContain('E2E build (advisory)');
    expect(resultNameOf('a push to a milestone')).toBe('E2E build (advisory, nothing to merge)');
  });

  it('runs the Feature specs alone, under their advisory name, on a pull request into a milestone', () => {
    const legs = legsOf('a pull request into a milestone');

    expect(legs).toEqual(['feature']);
    expect(legs.map((suite) => nameOf(suite))).toEqual(['E2E build (advisory, Feature specs)']);
    expect(legs.map((suite) => nameOf(suite))).not.toContain('E2E build');
    expect(resultNameOf('a pull request into a milestone')).toBe('E2E build (advisory, nothing to merge)');
  });

  it('finds the base branch report only on a pull request, and compares against it only then', () => {
    const find = stepNamed('Find the baseline report');
    const advisory = stepNamed('7. test:e2e:advisory');
    const pullRequest = EVENTS['a pull request into a milestone'].github;
    const push = EVENTS['a push to a milestone'].github;

    expect([pullRequest, push].map((github) => runs(find, 'feature', undefined, github))).toEqual([true, false]);
    expect(runs(find, 'strict', undefined, EVENTS['a pull request into main'].github)).toBe(false);
    expect(field(find, 'BASE_REF')).toBe('${{ github.base_ref }}');
    expect(field(find, 'continue-on-error')).toBe('true');
    expect(field(find, 'run')).toContain('node tools/find-advisory-baseline.ts "$BASE_REF"');
    expect(field(find, 'run')).toContain('BASELINE=');
    expect(field(advisory, 'run')).toContain('${BASELINE:+--baseline "$BASELINE"}');
    expect(job).toMatch(/\n {4}permissions:\n {6}contents: read\n {6}actions: read\n/);
  });

  it('writes the comparison to the check run output summary after the specs, on an advisory leg only, without failing the job', () => {
    const advisory = stepNamed('7. test:e2e:advisory');
    const publish = stepNamed('Publish the comparison to the check run');
    const run = required(field(publish, 'run'), 'the publish command');

    expect(steps.indexOf(publish)).toBeGreaterThan(steps.indexOf(advisory));
    expect(field(advisory, 'ADVISORY_CHECK_SUMMARY')).toBe(field(publish, 'ADVISORY_CHECK_SUMMARY'));
    expect(run).toContain('--method PATCH "repos/$GH_REPO/check-runs/$CHECK_RUN_ID"');
    expect(run).toContain("'output[title]=");
    expect(run).toContain('output[summary]=@');
    expect(run).toContain('node tools/advisory-summary.ts clip "$ADVISORY_CHECK_SUMMARY" >');
    expect(field(stepNamed('Find the baseline report'), 'ADVISORY_CHECK_SUMMARY')).toBe(field(publish, 'ADVISORY_CHECK_SUMMARY'));
    expect(field(publish, 'CHECK_RUN_ID')).toBe('${{ job.check_run_id }}');
    expect(field(publish, 'continue-on-error')).toBe('true');
    expect(job).toMatch(/\n {4}permissions:\n {6}contents: read\n {6}actions: read\n {6}checks: write\n/);
    expect(['strict', 'existing', 'feature'].map((suite) => runs(publish, suite))).toEqual([false, true, true]);
    expect(runs(publish, 'feature', 'failure')).toBe(true);
    expect(runs(publish, 'feature', 'skipped')).toBe(false);
    expect(runs(publish, 'feature', 'cancelled')).toBe(false);
  });

  it('gives the strict leg a 35-minute budget and each advisory leg its own 20, preparation included, and lets neither cancel the other', () => {
    const budget = required(/\n {4}timeout-minutes: (.+)\n/.exec(job)?.[1], 'the job budget');
    expect(['strict', 'existing', 'feature'].map((suite) => interpolate(budget, { matrix: { suite } }))).toEqual([35, 20, 20]);
  });

  it('lets Playwright stop a strict run and write its report before its 30-minute step fails, inside the job budget', () => {
    const budget = required(/\n {4}timeout-minutes: (.+)\n/.exec(job)?.[1], 'the job budget');
    const strict = required(field(stepNamed('7. test:e2e'), 'timeout-minutes'), 'the strict step budget');

    expect(Number(strict)).toBe(30);
    expect(playwrightConfigFor({ CI: 'true' }).globalTimeout).toBeLessThan(Number(strict) * 60_000);
    expect(Number(strict)).toBeLessThan(Number(interpolate(budget, { matrix: { suite: 'strict' } })));
    expect(field(stepNamed('7. test:e2e:advisory'), 'timeout-minutes')).toBeUndefined();
    expect(job).toMatch(/\n {4}strategy:\n {6}fail-fast: false\n/);
    expect(job).not.toMatch(/\n {4}continue-on-error:/);
    expect(workflow.match(/\n {2}[\w-]+:\n {4}(name|runs-on|needs):/g)).toHaveLength(2);
    expect(workflow).toMatch(/\njobs:\n {2}classify:\n {4}uses: \.\/\.github\/workflows\/classify-changed-files\.yml\n/);
    expect(job).toMatch(/\n {4}needs: classify\n/);
  });

  it('fetches the whole history, main included, for a group and keeps the strict checkout shallow', () => {
    const checkout = required(steps.find((step) => step.includes('uses: actions/checkout@')), 'the checkout');
    const depth = required(field(checkout, 'fetch-depth'), 'the fetch depth');

    expect(interpolate(depth, { matrix: { suite: 'strict' } })).toBe(1);
    expect(interpolate(depth, { matrix: { suite: 'existing' } })).toBe(0);
    expect(interpolate(depth, { matrix: { suite: 'feature' } })).toBe(0);
  });

  it('runs the strict suite only in the strict leg, and each group through the command that selects it', () => {
    const strict = stepNamed('7. test:e2e');
    const advisory = stepNamed('7. test:e2e:advisory');

    expect(field(strict, 'run')).toBe('pnpm test:e2e --shard="$SHARD/4"');
    expect(field(strict, 'SHARD')).toBe('${{ matrix.shard }}');
    expect(field(advisory, 'run')).toBe('pnpm test:e2e:advisory "$SUITE" --base origin/main ${BASELINE:+--baseline "$BASELINE"}');
    expect(field(advisory, 'SUITE')).toBe('${{ matrix.suite }}');
    expect(field(advisory, 'id')).toBe('advisory');
    expect(['strict', 'existing', 'feature'].map((suite) => [runs(strict, suite), runs(advisory, suite)])).toEqual([
      [true, false],
      [false, true],
      [false, true],
    ]);
    for (const key of ['DATABASE_URL', 'AUTH_TEST_LOGIN', 'E2E_SECTION_FAULTS', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']) {
      expect(field(advisory, key)).toBe(field(strict, key));
    }
    expect(advisory).not.toMatch(/E2E_LIVENESS|E2E_ADVISORY|--retries|--timeout|--workers|--max-failures/);
  });

  it('uploads each leg under an artifact name of its own', () => {
    const legs: readonly Leg[] = [{ suite: 'strict', shard: 1 }, { suite: 'strict', shard: 4 }, { suite: 'existing' }, { suite: 'feature' }];
    const names = legs.flatMap(({ suite, shard }) =>
      uploads
        .filter((step) => runs(step, suite, 'failure'))
        .map((step) => interpolate(required(field(step, 'name'), 'an artifact name'), { matrix: { suite, shard: shard ?? null } })),
    );

    expect(names).toEqual(['blob-report-1', 'blob-report-4', 'playwright-report-advisory-existing', 'playwright-report-advisory-feature']);
  });

  it('uploads a group report and its traces after a failure, never after an interrupted or skipped run', () => {
    const [upload, ...rest] = uploads.filter((step) => runs(step, 'feature', 'failure'));
    const paths = interpolate(required(/path: \|\n([\s\S]*?)\n\s+if-no-files-found/.exec(upload ?? '')?.[1], 'the paths'), { matrix: { suite: 'feature' } });

    expect(rest).toEqual([]);
    expect(asText(paths).split('\n').map((line) => line.trim())).toEqual([
      'playwright-report/advisory-feature',
      'test-results/advisory-feature',
    ]);
    expect(['success', 'failure', 'cancelled', 'skipped'].map((outcome) => uploads.some((step) => runs(step, 'existing', outcome)))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('keeps uploading each shard blob report whatever the strict run did', () => {
    expect(['success', 'failure', 'cancelled'].map((outcome) => uploads.filter((step) => runs(step, 'strict', outcome)).length)).toEqual([1, 1, 1]);
    expect(uploads.map((step) => field(step, 'path')).filter((path) => path === 'blob-report')).toHaveLength(1);
  });
});

describe('the required E2E build result', () => {
  const resultStep = (text: string): string => required(resultSteps.find((step) => step.includes(text)), `the result step with ${text}`);
  const verdict = resultStep('name: Require every shard to pass\n');
  const merge = resultStep('name: Merge the shard reports\n');
  const download = resultStep('uses: actions/download-artifact@');
  const upload = resultStep('uses: actions/upload-artifact@');

  it('waits for every leg, never skips, so it always resolves its name, and runs nothing else', () => {
    expect(result).toMatch(/\n {4}needs: \[classify, e2e-build\]\n/);
    expect(result).toMatch(/\n {4}if: \$\{\{ !cancelled\(\) \}\}\n/);
    expect(result).not.toMatch(/\n {4}strategy:/);
    expect(result).not.toMatch(/\n {4}continue-on-error:/);
  });

  it.each([
    ['a pull request into main', true],
    ['a push to main', true],
    ['a pull request into a milestone', false],
    ['a push to a milestone', false],
  ] as const)('treats %s as strict exactly when the matrix runs the strict shards', (event, strict) => {
    expect(strictOf(event)).toBe(strict);
    expect(legsOf(event).includes('strict')).toBe(strict);
  });

  it.each(['success', 'failure', 'cancelled', 'skipped'])('passes on strict events only when every shard succeeded, here %s', (legs) => {
    const ran = resultRuns(verdict, 'a push to main', legs);

    expect(ran).toBe(true);
    expect(field(verdict, 'run')).toBe('test "$LEGS" = success');
    expect(field(verdict, 'LEGS')).toBe('${{ needs.e2e-build.result }}');
  });

  it('does nothing on a milestone event, where advisory legs are allowed to be red', () => {
    for (const step of resultSteps) {
      expect(resultRuns(step, 'a push to a milestone', 'failure')).toBe(false);
      expect(resultRuns(step, 'a pull request into a milestone', 'failure')).toBe(false);
    }
  });

  it('merges every shard blob report into one HTML report and uploads it whatever the shards did, skipping it for Markdown alone', () => {
    expect(field(download, 'pattern')).toBe('blob-report-*');
    expect(field(download, 'merge-multiple')).toBe('true');
    expect(field(download, 'path')).toBe('all-blob-reports');
    expect(field(merge, 'run')).toBe('pnpm exec playwright merge-reports --reporter html ./all-blob-reports');
    expect(field(upload, 'name')).toBe('playwright-report-build');
    expect(field(upload, 'path')).toBe('playwright-report');
    expect(['success', 'failure'].map((legs) => resultRuns(upload, 'a pull request into main', legs))).toEqual([true, true]);
    expect([download, merge, upload].map((step) => resultRuns(step, 'a pull request into main', 'success', true))).toEqual([false, false, false]);
    expect(resultRuns(verdict, 'a pull request into main', 'success', true)).toBe(true);
  });
});
