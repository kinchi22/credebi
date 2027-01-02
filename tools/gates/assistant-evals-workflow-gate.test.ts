import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GATE_STEPS } from '../run-gates';
import { field, jobBlock, required, stepNamed, stepsOf } from './workflow-shape';

const WORKFLOWS = path.resolve('.github/workflows');
const NAME = 'assistant-evals.yml';
const read = (file: string): string => readFileSync(path.join(WORKFLOWS, file), 'utf8');
const workflow = (): string => read(NAME);
const blockOf = (key: string): string =>
  required(new RegExp(`\\n${key}:\\n((?:[ ]+.*\\n|\\n)+)`, 'u').exec(workflow())?.[1], `the ${key} block`);
const job = (): string => jobBlock(workflow(), 'evals');
const steps = (): readonly string[] => stepsOf(job());
const evalStep = (): string => stepNamed(steps(), 'Run the evals with the real model');

describe('the manual run of the Assistant evals', () => {
  it('is started by hand alone', () => {
    const triggers = [...blockOf('on').matchAll(/^ {2}([\w-]+):/gmu)].map(([, trigger]) => trigger);

    expect(triggers).toEqual(['workflow_dispatch']);
  });

  it('is started by no other workflow and by no gate', () => {
    const others = readdirSync(WORKFLOWS).filter((file) => file !== NAME);

    expect(others.filter((file) => /evals:assistant|assistant-evals/u.test(read(file)))).toEqual([]);
    expect(GATE_STEPS.map((step) => step.name)).not.toContain('evals:assistant');
  });

  it('waits for the approval of its own environment', () => {
    expect(job()).toMatch(/\n {4}environment:\n {6}name: assistant-evals\n/u);
  });

  it('never spends twice at once, and stops no run that is spending', () => {
    expect(field(blockOf('concurrency'), 'group')).toBe('assistant-evals');
    expect(field(blockOf('concurrency'), 'cancel-in-progress')).toBe('false');
  });

  it('hands the key to the step that runs the evals and to nothing else', () => {
    expect(field(evalStep(), 'ANTHROPIC_API_KEY')).toBe('${{ secrets.ANTHROPIC_API_KEY }}');
    expect(field(evalStep(), 'run')).toBe('pnpm evals:assistant');
    expect(workflow().match(/secrets[.[]|ANTHROPIC_API_KEY: /gu)).toHaveLength(2);
  });

  it('keeps the files and shows the summary whatever the verdict', () => {
    const upload = required(steps().find((step) => step.includes('actions/upload-artifact@')), 'the upload step');
    const summary = stepNamed(steps(), 'Show the verdict, the measures and the cost');

    expect(field(upload, 'if')).toBe('always()');
    expect(field(upload, 'path')).toBe('reports/assistant-evals');
    expect(field(summary, 'if')).toBe('always()');
    expect(field(summary, 'run')).toBe('node tools/assistant-evals/summary.ts >> "$GITHUB_STEP_SUMMARY"');
    expect(steps().indexOf(summary)).toBeGreaterThan(steps().indexOf(evalStep()));
  });
});
