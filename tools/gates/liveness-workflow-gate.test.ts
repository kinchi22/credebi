import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './run-gate';

const ci = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

const jobBlock = (id: string): string => {
  const start = ci.indexOf(`\n  ${id}:\n`);
  if (start === -1) throw new Error(`the job ${id} is missing`);
  const next = ci.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next === -1 ? ci.slice(start) : ci.slice(start, start + 1 + next);
};

const stepsOf = (job: string): readonly string[] =>
  job
    .slice(job.indexOf('\n    steps:\n'))
    .split(/\n {6}- /)
    .slice(1)
    .map((step) => `- ${step}`);

const MARKDOWN_ONLY =
  "!(needs.classify.result == 'success' && needs.classify.outputs.markdown_only == 'true')";

const named = (steps: readonly string[], name: string): string => {
  const step = steps.find((candidate) => candidate.includes(`name: ${name}\n`));
  if (step === undefined) throw new Error(`the step ${name} is missing`);
  return step;
};

const plan = jobBlock('liveness-plan');
const fixtures = jobBlock('liveness-fixtures');
const shard = jobBlock('liveness-shard');
const union = jobBlock('liveness-union');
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

  it('fails unless the plan, the fixtures and every leg succeeded, whatever the earlier steps did', () => {
    const verdict = named(unionSteps, 'Require every job to pass');

    expect(verdict).toContain('if: ${{ always() }}\n');
    expect(verdict).toContain('run: test "$PLAN" = success && test "$FIXTURES" = success && test "$LEGS" = success\n');
    expect(verdict).toContain('PLAN: ${{ needs.liveness-plan.result }}\n');
    expect(verdict).toContain('FIXTURES: ${{ needs.liveness-fixtures.result }}\n');
    expect(verdict).toContain('LEGS: ${{ needs.liveness-shard.result }}\n');
    expect(verdict).not.toContain(MARKDOWN_ONLY);
  });

  it('downloads every leg evidence and judges the union of as many shards as the plan set, on the same commit', () => {
    const download = unionSteps.find((step) => step.includes('uses: actions/download-artifact@'));
    const judge = named(unionSteps, 'Judge the union of the shards');

    expect(download).toContain('pattern: liveness-evidence-*\n');
    expect(download).toContain('path: liveness-evidence\n');
    expect(download).toContain('merge-multiple: true\n');
    expect(judge).toContain('run: pnpm verify:gates:e2e:union --shards "$SHARDS" --evidence liveness-evidence\n');
    expect(judge).toContain('SHARDS: ${{ needs.liveness-plan.outputs.total }}\n');
    expect(judge).toContain('&& always() }}\n');
    expect(unionSteps[0]).toContain('uses: actions/checkout@');
  });

  it('runs each leg as one shard of the plan and uploads its evidence whatever happened', () => {
    const run = named(shardSteps, 'E2E specs fail against an empty page');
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
    expect(count).toBe(4);
    const output = spawnSync(process.execPath, [
      '-e',
      /node -e '([^']+)'/.exec(plan)?.[1] ?? '',
    ], { encoding: 'utf8', env: { ...process.env, LIVENESS_SHARDS: String(count) } }).stdout;
    expect(JSON.parse(output)).toEqual([1, 2, 3, 4]);
    expect(plan).toContain('echo "total=$LIVENESS_SHARDS" >> "$GITHUB_OUTPUT"\n');
    for (const job of [shard, union]) expect(job).not.toMatch(/\/4\b|shards "?4/);
  });

  it('moves the fixtures to a job of their own that runs them one after another', () => {
    const steps = stepsOf(fixtures).map((step) => /name: (.+)\n/.exec(step)?.[1]);

    expect(fixtures).toContain('\n    name: Gate liveness fixtures\n');
    expect(fixtures).not.toMatch(/\n {4}strategy:/);
    expect(steps.filter((name) => name !== undefined)).toEqual([
      'Fixture and shape gates',
      'server-only build fixture',
      'Mutation threshold fixture',
      'Migration drift fixture',
      'Migration upgrade fixture',
    ]);
    expect(fixtures).not.toContain('playwright');
  });

  it('carries the Markdown-only condition to every step it inherited, so a failed classification runs them', () => {
    const unconditional = new Set(['Fixture and shape gates']);
    const probes = stepsOf(fixtures).filter((step) => /name: .+ fixture\n/.test(step));
    const inherited = [...probes, ...shardSteps, ...unionSteps.filter((step) => !step.includes('Require every job'))];

    for (const step of inherited) {
      const name = /name: (.+)\n/.exec(step)?.[1];
      if (name !== undefined && unconditional.has(name)) continue;
      const condition = /\bif: (.+)/.exec(step)?.[1] ?? '';
      expect(condition, step).toContain(MARKDOWN_ONLY);
    }
    expect(probes).toHaveLength(4);
    expect(fixtures).toContain('needs: classify\n');
    expect(shard).toContain('needs: [classify,');
    expect(union).toContain('needs: [classify,');
  });
});
