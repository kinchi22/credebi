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

const MARKDOWN_ONLY =
  "!(needs.classify.result == 'success' && needs.classify.outputs.markdown_only == 'true')";

describe('the Migration upgrade job in ci.yml', () => {
  const job = jobBlock('upgrade');

  it('is named Migration upgrade', () => {
    expect(job).toContain('name: Migration upgrade\n');
  });

  it('runs on pull requests only and skips on a Markdown-only pull request', () => {
    expect(job).toContain('needs: classify\n');
    expect(job).toContain(
      `if: \${{ !cancelled() && github.event_name == 'pull_request' && ${MARKDOWN_ONLY} }}\n`,
    );
  });

  it('checks out full history and caches the pnpm store', () => {
    expect(job).toContain('fetch-depth: 0\n');
    expect(job).toContain('cache: pnpm\n');
  });

  it('runs pnpm test:upgrade against the base branch tip', () => {
    expect(job).toContain('BASE_REF: ${{ github.base_ref }}\n');
    expect(job).toMatch(/run: pnpm test:upgrade --base "origin\/\$BASE_REF"\n/);
  });

  it('is not a prerequisite of the release sequence or of readiness', () => {
    for (const id of ['release', 'production-ready']) {
      expect(jobBlock(id)).not.toMatch(/needs:.*\bupgrade\b/);
    }
    expect(ci).not.toMatch(/needs\.upgrade\b/);
  });
});
