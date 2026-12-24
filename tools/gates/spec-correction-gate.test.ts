import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';

const workflow = readFileSync(
  path.join(REPO_ROOT, '.github', 'workflows', 'spec-correction.yml'),
  'utf8',
);

const recheck = readFileSync(
  path.join(REPO_ROOT, '.github', 'workflows', 'spec-correction-recheck.yml'),
  'utf8',
);

describe('the Spec correction workflow', () => {
  it('runs on a pull request only, so a review adds no second check of the same name', () => {
    expect(workflow).toMatch(/\non:\n {2}pull_request:\n/);
    expect(workflow).not.toContain('pull_request_review');
  });

  it('checks a pull request again when it is retargeted', () => {
    expect(workflow).toMatch(/pull_request:\n {4}types: \[[^\]]*\bedited\b[^\]]*\]/);
  });

  it('reads the base branch from the pull request event', () => {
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

describe('the Spec correction recheck workflow', () => {
  it('runs when a review is submitted or dismissed', () => {
    expect(recheck).toMatch(/\non:\n {2}pull_request_review:\n {4}types: \[submitted, dismissed\]\n/);
  });

  it('reruns the Spec correction run of the pull request on its head, which reads the reviews again', () => {
    expect(recheck).toContain('HEAD_SHA: ${{ github.event.pull_request.head.sha }}');
    expect(recheck).toContain('actions/workflows/spec-correction.yml/runs?event=pull_request&head_sha=$HEAD_SHA');
    expect(recheck).toContain('gh api -X POST "repos/$REPOSITORY/actions/runs/$run_id/rerun"');
  });

  it('waits for a Spec correction run still in progress, which cannot be rerun', () => {
    expect(recheck).toMatch(/timeout \d+ gh run watch "\$run_id"/);
  });

  it('fails when the pull request has no Spec correction run to rerun', () => {
    expect(recheck).toContain('exit 1');
  });

  it('may rerun workflows and nothing more', () => {
    expect(recheck).toMatch(/\n {4}permissions:\n {6}actions: write\n {4}steps:/);
  });

  it('names no job Spec correction, so it never stands in for the required check', () => {
    expect(recheck).not.toMatch(/\n {4}name: Spec correction\n/);
  });
});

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
