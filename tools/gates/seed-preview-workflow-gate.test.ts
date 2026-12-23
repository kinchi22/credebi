import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../../packages/seeder/src/scenario';
import { REPO_ROOT } from '../run-command';

const text = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'seed-preview.yml'), 'utf8');
const steps = (text.split(/^ {4}steps:\n/m)[1] ?? '').split(/^ {6}- /m).slice(1);

describe('the seed Preview workflow', () => {
  it('runs only when dispatched by hand', () => {
    const triggers = /^on:\n((?: {2}.*\n|\n)+)/m.exec(text)?.[1] ?? '';
    expect(triggers.match(/^ {2}[a-z_]+:/gm)).toEqual(['  workflow_dispatch:']);
  });

  it('seeds only from main, inside the preview-database environment', () => {
    expect(text.match(/^ {4}if: .*$/gm)).toEqual(["    if: github.ref == 'refs/heads/main'"]);
    expect(text).toMatch(/environment:\n {6}name: preview-database\n/);
    expect(text.match(/^ {2}[a-z-]+:\n {4}if:/gm)).toHaveLength(1);
  });

  it('queues runs against the shared database one at a time', () => {
    expect(text).toMatch(/^concurrency:\n {2}group: seed-preview\n {2}cancel-in-progress: false\n/m);
  });

  it('offers every Scenario the Preview accepts, and all', () => {
    const block = /scenario:\n(?: {8}.*\n)*? {8}options:\n((?: {10}- .*\n)+)/.exec(text)?.[1] ?? '';
    const offered = block.match(/- (.*)/g)?.map((line) => line.slice(2));
    const accepted = Object.entries(SCENARIOS)
      .filter(([, traits]) => traits.routine)
      .map(([name]) => name);
    expect(offered).toEqual([...accepted, 'all']);
  });

  it('reads the database from the environment secret in one step only', () => {
    const secretSteps = steps.filter((step) => step.includes('PREVIEW_DATABASE_URL'));
    expect(secretSteps).toHaveLength(1);
    expect(secretSteps[0]).toContain('DATABASE_URL: ${{ secrets.PREVIEW_DATABASE_URL }}');
    expect(secretSteps[0]).toContain('pnpm db:seed');
    expect(text.match(/secrets\./g)).toHaveLength(1);
  });

  it('never interpolates an input into a shell script', () => {
    const script = text.split('run: |')[1] ?? '';
    expect(script).toContain('pnpm db:seed');
    expect(script).not.toContain('${{');
  });
});
