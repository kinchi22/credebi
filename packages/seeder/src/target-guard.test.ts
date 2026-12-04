import { describe, expect, it } from 'vitest';
import { checkScenarioTarget, checkTarget, PREVIEW_DATABASE_HOSTS } from './target-guard';

const PREVIEW = 'ep-preview-123.ap-southeast-1.aws.neon.tech';

describe('checkTarget', () => {
  it.each([
    'postgresql://postgres:postgres@localhost:5432/credebi',
    'postgres://u:p@127.0.0.1:55001/test',
    'postgresql://u:p@[::1]:5432/credebi',
    'postgresql://u:p@LOCALHOST/credebi',
  ])('accepts the loopback database %s as local', (url) => {
    expect(checkTarget(url, [PREVIEW])).toEqual({ ok: true, value: 'local' });
  });

  it('accepts a database on a listed Preview host as preview', () => {
    expect(
      checkTarget(`postgresql://u:p@${PREVIEW}/credebi?sslmode=verify-full`, [PREVIEW]),
    ).toEqual({ ok: true, value: 'preview' });
  });

  it.each([
    ['a production-looking Neon host', 'postgresql://u:p@ep-prod-9.ap-southeast-1.aws.neon.tech/credebi'],
    ['the Preview host with the pooler suffix', `postgresql://u:p@${PREVIEW.replace('-123', '-123-pooler')}/credebi`],
    ['a host that merely starts with localhost', 'postgresql://u:p@localhost.example.com/credebi'],
    ['a host that merely ends with the Preview host', `postgresql://u:p@evil.${PREVIEW}/credebi`],
    ['an address that is loopback only by prefix', 'postgresql://u:p@127.0.0.1.example.com/credebi'],
    ['a listing of several hosts', `postgresql://u:p@localhost,${PREVIEW}/credebi`],
    ['no host', 'postgresql:///credebi'],
    ['a host named in the query', 'postgresql://u:p@localhost/credebi?host=ep-prod-9.aws.neon.tech'],
    ['an address named in the query', 'postgresql://u:p@localhost/credebi?hostaddr=10.0.0.1'],
    ['something that is not a URL', 'not a url'],
  ])('refuses %s', (_name, url) => {
    const result = checkTarget(url, [PREVIEW]);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.message).toContain('The seeder refuses this database');
  });

  it.each(PREVIEW_DATABASE_HOSTS)('accepts the committed Preview host %s as preview', (host) => {
    expect(checkTarget(`postgresql://u:p@${host}/credebi?sslmode=verify-full`)).toEqual({
      ok: true,
      value: 'preview',
    });
  });

  it('commits both the direct and the pooled Preview endpoint', () => {
    expect(PREVIEW_DATABASE_HOSTS).toHaveLength(2);
    expect(PREVIEW_DATABASE_HOSTS.some((host) => host.includes('-pooler.'))).toBe(true);
  });

  it('refuses a Neon host that is not a committed Preview host', () => {
    expect(checkTarget('postgresql://u:p@ep-any.aws.neon.tech/credebi').ok).toBe(false);
  });

  it('does not read NODE_ENV', () => {
    const before = process.env['NODE_ENV'];
    process.env['NODE_ENV'] = 'development';
    const asDevelopment = checkTarget('postgresql://u:p@ep-prod-9.aws.neon.tech/credebi');
    process.env['NODE_ENV'] = 'test';
    const asTest = checkTarget('postgresql://u:p@ep-prod-9.aws.neon.tech/credebi');
    if (before === undefined) {
      delete process.env['NODE_ENV'];
    } else {
      process.env['NODE_ENV'] = before;
    }

    expect(asDevelopment.ok).toBe(false);
    expect(asTest.ok).toBe(false);
  });
});

describe('checkScenarioTarget', () => {
  it.each(['empty', 'typical', 'edge', 'complex'] as const)('lets %s run on local and Preview', (scenario) => {
    expect(checkScenarioTarget(scenario, 'local')).toEqual({ ok: true, value: 'local' });
    expect(checkScenarioTarget(scenario, 'preview')).toEqual({ ok: true, value: 'preview' });
  });

  it('lets Large run on a local database', () => {
    expect(checkScenarioTarget('large', 'local')).toEqual({ ok: true, value: 'local' });
  });

  it('refuses Large on the Preview database', () => {
    const result = checkScenarioTarget('large', 'preview');

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.message).toContain('large is never seeded on the Preview database');
  });
});
