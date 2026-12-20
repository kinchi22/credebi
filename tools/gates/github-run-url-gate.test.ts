import { describe, expect, it } from 'vitest';
import { githubRunUrl } from '../github-run-url';

const base = { GITHUB_REPOSITORY: 'owner/repo', GITHUB_RUN_ID: '42' };

describe('the Actions run link', () => {
  it('uses the server GITHUB_SERVER_URL names', () => {
    expect(githubRunUrl({ ...base, GITHUB_SERVER_URL: 'https://github.com' })).toBe('https://github.com/owner/repo/actions/runs/42');
  });

  it('defaults the server to github.com', () => {
    expect(githubRunUrl(base)).toBe('https://github.com/owner/repo/actions/runs/42');
  });

  it('follows a non-default host', () => {
    expect(githubRunUrl({ ...base, GITHUB_SERVER_URL: 'https://git.example.test' })).toBe('https://git.example.test/owner/repo/actions/runs/42');
  });

  it('adds no run attempt', () => {
    expect(githubRunUrl({ ...base, GITHUB_RUN_ATTEMPT: '3' })).toBe('https://github.com/owner/repo/actions/runs/42');
  });

  it('is undefined without a repository', () => {
    expect(githubRunUrl({ GITHUB_RUN_ID: '42' })).toBeUndefined();
  });

  it('is undefined without a run id', () => {
    expect(githubRunUrl({ GITHUB_REPOSITORY: 'owner/repo' })).toBeUndefined();
  });
});
