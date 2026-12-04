import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './run-gate';

const text = readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'seed-preview.yml'), 'utf8');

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

  it('reads the database from the environment secret only', () => {
    expect(text).toContain('DATABASE_URL: ${{ secrets.PREVIEW_DATABASE_URL }}');
  });

  it('never interpolates an input into a shell script', () => {
    const script = text.split('run: |')[1] ?? '';
    expect(script).toContain('pnpm db:seed');
    expect(script).not.toContain('${{');
  });
});
