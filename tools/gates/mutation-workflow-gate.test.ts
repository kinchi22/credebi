import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';
import { asText, evaluate, field, interpolate, jobBlock, MARKDOWN_ONLY, required, stepNamed, stepsOf, truthy } from './workflow-shape';

const ci = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

const plan = jobBlock(ci, 'mutation-plan');
const shard = jobBlock(ci, 'mutation-shard');
const aggregate = jobBlock(ci, 'mutation');
const shardSteps = stepsOf(shard);
const aggregateSteps = stepsOf(aggregate);

const classified = (result: string, markdownOnly: string) => ({
  needs: { classify: { result, outputs: { markdown_only: markdownOnly } } },
});

const runs = (job: string): readonly boolean[] => {
  const condition = required(field(job, 'if'), 'the if of the job').replace(/^\$\{\{ (.+) \}\}$/, '$1');
  return [['success', 'true'], ['success', 'false'], ['failure', 'true'], ['cancelled', '']].map(([result, only]) =>
    truthy(evaluate(condition.replace('!cancelled()', 'always()'), classified(result ?? '', only ?? ''))),
  );
};

describe('the Mutation testing jobs', () => {
  it('has exactly one job named Mutation testing, the aggregate, which waits for every shard', () => {
    expect(ci.match(/\n {4}name: Mutation testing\n/g)).toHaveLength(1);
    expect(aggregate).toContain('\n    name: Mutation testing\n');
    expect(aggregate).toContain('\n    needs: [classify, mutation-plan, mutation-shard]\n');
    expect(aggregate).not.toMatch(/\n {4}(strategy|continue-on-error):/);
  });

  it('skips the aggregate and the shards on a Markdown-only pull request alone', () => {
    for (const job of [aggregate, shard]) expect(runs(job)).toEqual([false, true, true, true]);
    expect(aggregate).toContain(`\n    if: \${{ always() && ${MARKDOWN_ONLY} }}\n`);
  });

  it('passes only when every shard succeeded, whether one failed, was cancelled or was skipped', () => {
    const verdict = stepNamed(aggregateSteps, 'Require every shard to pass');
    const command = required(/\brun: (.+)/.exec(verdict)?.[1], 'the verdict command');

    expect(verdict).toContain('if: ${{ always() }}');
    for (const result of ['success', 'failure', 'cancelled', 'skipped']) {
      const env = {
        SHARDS_RESULT: asText(
          interpolate(required(/SHARDS_RESULT: (.+)/.exec(verdict)?.[1], 'the result'), {
            needs: { 'mutation-shard': { result } },
          }),
        ),
      };

      expect(spawnSync('sh', ['-c', command], { env }).status === 0).toBe(result === 'success');
    }
  });

  it('sets the shard count in one place and runs one leg per shard', () => {
    const count = Number(/MUTATION_SHARDS: (\d+)\n/.exec(plan)?.[1]);
    const output = spawnSync(process.execPath, ['-e', /node -e '([^']+)'/.exec(plan)?.[1] ?? ''], {
      encoding: 'utf8',
      env: { ...process.env, LIVENESS_SHARDS: '', MUTATION_SHARDS: String(count) },
    }).stdout;

    expect(ci.match(/MUTATION_SHARDS: \d+\n/g)).toHaveLength(1);
    expect(count).toBeGreaterThan(1);
    expect(JSON.parse(output)).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(plan).toContain('echo "total=$MUTATION_SHARDS" >> "$GITHUB_OUTPUT"\n');
    expect(shard).toContain('\n      fail-fast: false\n');
    expect(shard).toContain('\n        shard: ${{ fromJSON(needs.mutation-plan.outputs.shards) }}\n');
    expect(shard).toContain(
      '\n    name: Mutation testing (shard ${{ matrix.shard }}/${{ needs.mutation-plan.outputs.total }})\n',
    );
    const measure = stepNamed(shardSteps, 'Mutate the files of this shard');
    expect(measure).toContain('run: env -u GITHUB_STEP_SUMMARY node tools/mutation-run.ts shard "$SHARD" "$SHARDS"\n');
    expect(measure).toContain('SHARD: ${{ matrix.shard }}\n');
    expect(measure).toContain('SHARDS: ${{ needs.mutation-plan.outputs.total }}');
  });

  it('states in the job summary why it cannot merge when the plan did not succeed', () => {
    const reason = stepNamed(aggregateSteps, 'Say that the plan did not succeed');
    const command = required(/\brun: \|\n([\s\S]*?)\n {8}env:/.exec(reason)?.[1], 'the command of the reason');
    const condition = required(/\bif: \$\{\{ (.+) \}\}/.exec(reason)?.[1], 'the if of the reason');
    const directory = mkdtempSync(path.join(tmpdir(), 'mutation-plan-'));
    const summary = path.join(directory, 'summary.md');

    for (const result of ['success', 'failure', 'cancelled', 'skipped']) {
      expect(truthy(evaluate(condition, { needs: { 'mutation-plan': { result } } }))).toBe(result !== 'success');
    }
    const run = spawnSync('sh', ['-c', command], { env: { PLAN_RESULT: 'failure', GITHUB_STEP_SUMMARY: summary } });

    expect(run.status).not.toBe(0);
    expect(readFileSync(summary, 'utf8')).toBe(
      '**Incomplete:** the Mutation testing plan job ended in failure, so there is no shard count to merge.\n',
    );
    expect(aggregateSteps.indexOf(reason)).toBeLessThan(
      aggregateSteps.indexOf(stepNamed(aggregateSteps, 'Merge the shard reports')),
    );
    rmSync(directory, { recursive: true, force: true });
  });

  it('uploads what a shard wrote whatever happened, under a name of its own', () => {
    const upload = required(
      shardSteps.find((step) => step.includes('uses: actions/upload-artifact@')),
      'the upload of a shard',
    );

    expect(upload).toContain('if: always()\n');
    expect(upload).toContain('name: mutation-shard-${{ matrix.shard }}\n');
    expect(upload).toContain('path: reports/mutation-shard\n');
    expect(upload).toContain('overwrite: true\n');
  });

  it('merges the reports of as many shards as the plan set, then judges the floor and the Change score', () => {
    const download = required(
      aggregateSteps.find((step) => step.includes('uses: actions/download-artifact@')),
      'the download of the shards',
    );
    const at = (name: string): number => aggregateSteps.indexOf(stepNamed(aggregateSteps, name));

    expect(download).toContain('pattern: mutation-shard-*\n');
    expect(download).toContain('path: mutation-shards\n');
    expect(download).toContain('merge-multiple: true');
    expect(stepNamed(aggregateSteps, 'Merge the shard reports')).toContain(
      'run: node tools/mutation-run.ts merge "$SHARDS" mutation-shards\n',
    );
    expect(stepNamed(aggregateSteps, 'Judge the floor')).toContain('run: node tools/mutation-run.ts floor\n');
    for (const name of ['Judge the floor', 'Change score']) {
      expect(stepNamed(aggregateSteps, name)).toContain('if: always()\n');
    }
    expect(at('Merge the shard reports')).toBeLessThan(at('Judge the floor'));
    expect(at('Judge the floor')).toBeLessThan(at('Change score'));
  });
});
