import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GATE_STEPS } from '../run-gates';
import { evaluate, field, jobBlock, required, stepNamed, stepsOf } from './workflow-shape';

const GITHUB = path.resolve('.github');
const NAME = 'workflows/assistant-evals.yml';
const read = (file: string): string => readFileSync(path.join(GITHUB, file), 'utf8');

const meaningful = (text: string): string =>
  text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'))
    .join('\n')
    .replace(/(uses: [\w./-]+)@[\w.-]+/gu, '$1');

const WHOLE_WORKFLOW = `name: Assistant evals
on:
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: assistant-evals
  cancel-in-progress: false
jobs:
  evals:
    name: Measure the Assistant with the real model
    environment:
      name: assistant-evals
      deployment: false
    runs-on: ubuntu-latest
    timeout-minutes: 60
    steps:
      - name: Refuse to run a run again
        if: github.run_attempt != 1
        run: |
          echo "Only the first attempt of a run runs the evals, so nothing was spent. Start a new run instead." | tee -a "$GITHUB_STEP_SUMMARY"
          exit 1
      - uses: actions/checkout
        with:
          persist-credentials: false
      - uses: pnpm/action-setup
      - uses: actions/setup-node
        with:
          node-version-file: .nvmrc
          package-manager-cache: false
      - run: pnpm install --frozen-lockfile
      - name: Run the evals with the real model
        env:
          ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}
        run: pnpm evals:assistant
      - name: Show the verdict, the measures and the cost
        if: always() && github.run_attempt == 1
        run: node tools/assistant-evals/summary.ts >> "$GITHUB_STEP_SUMMARY"
      - uses: actions/upload-artifact
        if: always() && github.run_attempt == 1
        with:
          name: assistant-evals
          path: reports/assistant-evals`;

const refusal = (): string =>
  stepNamed(stepsOf(jobBlock(read(NAME), 'evals')), 'Refuse to run a run again');

describe('the manual run of the Assistant evals', () => {
  it('is exactly this: one hand-started trigger, read access, one run at a time, the key in one step', () => {
    expect(meaningful(read(NAME))).toBe(WHOLE_WORKFLOW);
  });

  it('is reached by no other workflow, action or gate', () => {
    const others = readdirSync(GITHUB, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.ya?ml$/u.test(file) && file !== NAME,
    );

    expect(others.length).toBeGreaterThan(1);
    expect(others.filter((file) => /evals:assistant|assistant[-_ ]?evals/iu.test(read(file)))).toEqual([]);
    expect(GATE_STEPS.map((step) => step.name)).not.toContain('evals:assistant');
  });

  it.each([
    [1, false],
    [2, true],
  ])('on attempt %d refuses the run: %s', (attempt, refused) => {
    const condition = required(field(refusal(), 'if'), 'the condition');

    expect(evaluate(condition, { github: { run_attempt: attempt } })).toBe(refused);
  });

  it('says why a second attempt did nothing, and stops the job there', () => {
    const script = refusal().split('run: |\n')[1] ?? '';
    const summary = path.join(mkdtempSync(path.join(tmpdir(), 'assistant-evals-')), 'summary.md');

    const ran = spawnSync('bash', ['-e', '-c', script], { encoding: 'utf8', env: { GITHUB_STEP_SUMMARY: summary } });

    expect(ran.status).toBe(1);
    expect(readFileSync(summary, 'utf8')).toContain('Start a new run instead.');
  });
});
