import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './run-gate';

const workflow = readFileSync(
  path.join(REPO_ROOT, '.github', 'workflows', 'spec-correction.yml'),
  'utf8',
);

describe('the Spec correction workflow', () => {
  it('runs on a pull request and on a review of one', () => {
    expect(workflow).toMatch(/\non:\n {2}pull_request:\n(?: {4}.*\n)* {2}pull_request_review:\n/);
  });

  it('checks a pull request again when it is retargeted', () => {
    expect(workflow).toMatch(/pull_request:\n {4}types: \[[^\]]*\bedited\b[^\]]*\]/);
  });

  it('reads the base branch from the pull request, which a review event also carries', () => {
    expect(workflow).toContain('BASE_REF: ${{ github.event.pull_request.base.ref }}');
    expect(workflow).not.toContain('github.base_ref');
  });

  it('names its job Spec correction', () => {
    expect(workflow).toContain('\n    name: Spec correction\n');
  });

  it('runs the decision CLI over the pull request files', () => {
    expect(workflow).toContain('| node tools/check-spec-correction.ts');
  });

  it('reads the whole history, so the merge base with main exists', () => {
    expect(workflow).toContain('fetch-depth: 0');
  });
});

const run = (input: string, env: Record<string, string>) => {
  const result = spawnSync(
    process.execPath,
    [path.join(REPO_ROOT, 'tools', 'check-spec-correction.ts')],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      input,
      shell: false,
      env: { PATH: process.env['PATH'] ?? '', ...env },
    },
  );
  return { status: result.status ?? -1, stderr: result.stderr, stdout: result.stdout };
};

describe('the Spec correction CLI', () => {
  it('passes a pull request into main without reading any fact', () => {
    expect(run('e2e/a.spec.ts\n', { BASE_REF: 'main' }).status).toBe(0);
  });

  it('passes a milestone pull request touching no e2e file without reading any fact', () => {
    expect(run('apps/web/app/page.tsx\n', { BASE_REF: 'milestone/ledger' }).status).toBe(0);
  });

  it('fails an empty file list', () => {
    expect(run('', { BASE_REF: 'milestone/ledger' }).status).toBe(1);
  });

  it('fails when the base branch is not given', () => {
    expect(run('e2e/a.spec.ts\n', {}).status).toBe(1);
  });

  it('fails when a fact cannot be read', () => {
    const result = run('e2e/a.spec.ts\n', { BASE_REF: 'milestone/no-such-branch-here' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('git merge-base');
  });
});
