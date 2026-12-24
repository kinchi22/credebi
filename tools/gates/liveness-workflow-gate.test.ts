import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';
import { asText, evaluate, interpolate, jobBlock, MARKDOWN_ONLY, stepNamed, stepsOf, truthy } from './workflow-shape';

const ci = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

const playwrightInstall = readFileSync(path.join(REPO_ROOT, '.github', 'actions', 'playwright-install', 'action.yml'), 'utf8');

const plan = jobBlock(ci, 'liveness-plan');
const fixtures = jobBlock(ci, 'liveness-fixtures');
const shard = jobBlock(ci, 'liveness-shard');
const union = jobBlock(ci, 'liveness-union');
const shardSteps = stepsOf(shard);
const unionSteps = stepsOf(union);

describe('the Gate liveness jobs', () => {
  it('has exactly one job named Gate liveness, the aggregate', () => {
    expect(ci.match(/\n {4}name: Gate liveness\n/g)).toHaveLength(1);
    expect(union).toContain('\n    name: Gate liveness\n');
  });

  it('never skips the aggregate, and has it wait for the plan, the fixtures and every leg', () => {
    expect(union).toContain('\n    needs: [classify, liveness-plan, liveness-fixtures, liveness-shard]\n');
    expect(union).toContain('\n    if: ${{ always() }}\n');
    expect(union).not.toMatch(/\n {4}(strategy|continue-on-error):/);
  });

  it('passes only when the plan, the fixtures and every leg succeeded, whatever the other results were', () => {
    const verdict = stepNamed(unionSteps, 'Require every job to pass');
    const results = ['success', 'failure', 'cancelled', 'skipped'];
    const command = /\brun: (.+)/.exec(verdict)?.[1] ?? '';
    const condition = /\bif: \$\{\{ (.+) \}\}/.exec(verdict)?.[1] ?? '';

    expect(verdict).toContain('if: ${{ always() }}');
    expect(verdict).not.toContain(MARKDOWN_ONLY);
    for (const planResult of results) {
      for (const fixturesResult of results) {
        for (const legsResult of results) {
          const needs = {
            'liveness-plan': { result: planResult },
            'liveness-fixtures': { result: fixturesResult },
            'liveness-shard': { result: legsResult },
          };
          const env = Object.fromEntries(
            ['PLAN', 'FIXTURES', 'LEGS'].map((key) => [
              key,
              asText(interpolate(new RegExp(`\\n\\s+${key}: (.+)`).exec(verdict)?.[1] ?? '', { needs })),
            ]),
          );

          expect(truthy(evaluate(condition, { needs }))).toBe(true);
          expect(spawnSync('sh', ['-c', command], { env }).status === 0).toBe(
            [planResult, fixturesResult, legsResult].every((result) => result === 'success'),
          );
        }
      }
    }
  });

  it('downloads every leg evidence and judges the union of as many shards as the plan set, on the same commit', () => {
    const download = unionSteps.find((step) => step.includes('uses: actions/download-artifact@'));
    const judge = stepNamed(unionSteps, 'Judge the union of the shards');

    expect(download).toContain('pattern: liveness-evidence-*\n');
    expect(download).toContain('path: liveness-evidence\n');
    expect(download).toContain('merge-multiple: true\n');
    expect(judge).toContain('run: pnpm verify:gates:e2e:union --shards "$SHARDS" --evidence liveness-evidence\n');
    expect(judge).toContain('SHARDS: ${{ needs.liveness-plan.outputs.total }}\n');
    expect(judge).toContain('&& always() }}\n');
    expect(unionSteps[0]).toContain('uses: actions/checkout@');
  });

  it('runs each leg as one shard of the plan and uploads its evidence whatever happened', () => {
    const run = stepNamed(shardSteps, 'E2E specs fail against an empty page');
    const upload = shardSteps.find((step) => step.includes('uses: actions/upload-artifact@'));

    expect(shard).toContain('\n    needs: [classify, liveness-plan]\n');
    expect(shard).toContain('\n    if: ${{ !cancelled() }}\n');
    expect(shard).toContain('\n      fail-fast: false\n');
    expect(shard).toContain('\n        shard: ${{ fromJSON(needs.liveness-plan.outputs.shards) }}\n');
    expect(shard).toContain(
      '\n    name: Gate liveness (shard ${{ matrix.shard }}/${{ needs.liveness-plan.outputs.total }})\n',
    );
    expect(run).toContain('run: pnpm verify:gates:e2e\n');
    expect(run).toContain('E2E_LIVENESS_SHARD: ${{ matrix.shard }}/${{ needs.liveness-plan.outputs.total }}\n');
    expect(run).toContain('E2E_LIVENESS_EVIDENCE: liveness-evidence/shard-${{ matrix.shard }}.json\n');
    expect(upload).toContain('&& always() }}\n');
    expect(upload).toContain('name: liveness-evidence-${{ matrix.shard }}\n');
    expect(upload).toContain('path: liveness-evidence/shard-${{ matrix.shard }}.json\n');
    expect(upload).toContain('if-no-files-found: error\n');
  });

  it('sets the shard count in one place', () => {
    const env = ci.match(/LIVENESS_SHARDS: (\d+)\n/g);
    const count = Number(/LIVENESS_SHARDS: (\d+)\n/.exec(plan)?.[1]);

    expect(env).toHaveLength(1);
    expect([2, 4]).toContain(count);
    const output = spawnSync(process.execPath, [
      '-e',
      /node -e '([^']+)'/.exec(plan)?.[1] ?? '',
    ], { encoding: 'utf8', env: { ...process.env, LIVENESS_SHARDS: String(count) } }).stdout;
    expect(JSON.parse(output)).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(plan).toContain('echo "total=$LIVENESS_SHARDS" >> "$GITHUB_OUTPUT"\n');
    for (const job of [shard, union]) expect(job).not.toMatch(/\/\d+\n|shards "?\d/);
  });

  it('runs the fixture probes one after another in a job without a browser, apart from the legs', () => {
    const steps = stepsOf(fixtures).map((step) => /name: (.+)\n/.exec(step)?.[1]);

    expect(fixtures).toContain('\n    name: Gate liveness fixtures\n');
    expect(fixtures).not.toMatch(/\n {4}strategy:/);
    expect(steps.filter((name) => name !== undefined)).toEqual([
      'Fixture and shape gates',
      'server-only build fixture',
      'Mutation threshold fixture',
      'Migration drift fixture',
      'Migration upgrade fixture',
      'Migration constraints fixture',
    ]);
    expect(fixtures).not.toContain('playwright');
  });

  it('skips the build, browser and probe steps on a Markdown-only pull request and runs them when classification failed', () => {
    const unconditional = new Set(['Fixture and shape gates']);
    const probes = stepsOf(fixtures).filter((step) => /name: .+ fixture\n/.test(step));
    const inherited = [...probes, ...shardSteps, ...unionSteps.filter((step) => !step.includes('Require every job'))];

    for (const step of inherited) {
      const name = /name: (.+)\n/.exec(step)?.[1];
      if (name !== undefined && unconditional.has(name)) continue;
      const condition = (/\bif: \$\{\{ (.+) \}\}/.exec(step)?.[1] ?? '').replace(/ && always\(\)$/, '');
      const runs = (result: string, markdownOnly: string): boolean =>
        truthy(evaluate(condition, { needs: { classify: { result, outputs: { markdown_only: markdownOnly } } } }));

      expect([runs('success', 'true'), runs('success', 'false'), runs('failure', 'true'), runs('cancelled', '')], step).toEqual([
        false,
        true,
        true,
        true,
      ]);
    }
    expect(stepNamed(stepsOf(fixtures), 'Fixture and shape gates')).not.toContain('if:');
    expect(stepNamed(stepsOf(fixtures), 'Fixture and shape gates')).toMatch(/run: pnpm verify:gates$/m);
    expect(stepNamed(shardSteps, 'Install Playwright browsers')).toMatch(
      /uses: \.\/\.github\/actions\/playwright-install$/m,
    );
    expect(stepNamed(shardSteps, 'Install Playwright browsers')).not.toContain('with:');
    expect(playwrightInstall).toMatch(/\n {2}browsers:\n(?: {4}.+\n)*? {4}default: chromium webkit\n/);
    expect(playwrightInstall).not.toMatch(/playwright install[^\n]*\b(chromium|webkit)\b/);
    expect(playwrightInstall.match(/playwright install[^\n]*\$BROWSERS/g)).toHaveLength(4);
    expect(fixtures).toContain('if: ${{ !cancelled() }}\n');
    expect(probes).toHaveLength(5);
    expect(fixtures).toContain('needs: classify\n');
    expect(shard).toContain('needs: [classify,');
    expect(union).toContain('needs: [classify,');
  });
});
