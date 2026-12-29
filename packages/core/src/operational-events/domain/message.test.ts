import { describe, expect, it } from 'vitest';
import { describeError } from '../../logging/domain/describe-error';
import { buildMessage, sampleMessage } from './message';

const AT = new Date('2027-01-15T08:00:00.000Z');

describe('sampleMessage', () => {
  it('describes the event in the given environment with no commit or deployment', () => {
    const { embeds, allowed_mentions: mentions } = sampleMessage('Database unreachable', AT, 'test');

    expect(mentions).toEqual({ parse: [] });
    expect(embeds[0].title).toBe('Database unreachable');
    expect(embeds[0].fields.map((field) => field.name)).toEqual([
      'Severity',
      'Environment',
      'Count',
      'Logs',
    ]);
  });
});

describe('sampleMessage of Authentication refusals', () => {
  it('is a warning with its own colour, at its threshold', () => {
    const { embeds } = sampleMessage('Authentication refusals', AT, 'test');

    expect(embeds[0].color).toBe(0xf1c40f);
    expect(embeds[0].fields).toContainEqual({ name: 'Severity', value: 'warning', inline: true });
    expect(embeds[0].fields).toContainEqual({ name: 'Count', value: '20 in 10 minutes', inline: true });
  });
});

describe('sampleMessage of User registered', () => {
  it('is an info message with no count and no note about the logs', () => {
    const { embeds } = sampleMessage('User registered', AT, 'test');

    expect(embeds[0].color).toBe(0x3498db);
    expect(embeds[0].fields).toEqual([
      { name: 'Severity', value: 'info', inline: true },
      { name: 'Environment', value: 'test', inline: true },
    ]);
  });
});

describe('buildMessage', () => {
  const base = {
    event: 'Database unreachable',
    count: 3,
    suppressed: 0,
    at: AT,
  } as const;

  it('leaves out a commit that is not a full lowercase SHA', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: 'main', deploymentUrl: null },
    });

    expect(embeds[0].fields.map((field) => field.name)).not.toContain('Commit');
  });

  it('shortens a full commit SHA to seven characters', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: 'ABCDEF0123456789ABCDEF0123456789ABCDEF01', deploymentUrl: null },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Commit', value: '`abcdef0`', inline: true });
  });

  it('leaves out an environment or a deployment outside the allowed shape', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'Prod ENV', commit: null, deploymentUrl: 'https://x.test/path?q=1' },
    });

    expect(embeds[0].fields.map((field) => field.name)).toEqual(['Severity', 'Count', 'Logs']);
  });

  it('counts the occurrences against the window in minutes', () => {
    const { embeds } = buildMessage({
      ...base,
      count: 1,
      source: { environment: 'production', commit: null, deploymentUrl: null },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Count', value: '1 in 5 minutes', inline: true });
  });

  it('keeps an error name without its code when the code is outside the allowed shape', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: null, deploymentUrl: null },
      log: {
        event: 'x.y',
        error: describeError(Object.assign(new Error('m'), { code: 'a b' })),
      },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Error', value: '`Error`' });
  });

  const SOURCE = { environment: 'production', commit: null, deploymentUrl: null };
  const named = (fields: readonly { name: string; value: string }[], name: string) =>
    fields.find((field) => field.name === name)?.value;

  it.each([
    ['production', true],
    ['p', true],
    ['preview-2', true],
    ['a'.repeat(30), true],
    ['a'.repeat(31), false],
    ['Production', false],
    ['1abc', false],
    ['-abc', false],
    [' production', false],
    ['production ', false],
    ['prod_uction', false],
    ['', false],
  ])('treats the environment %j as allowed: %s', (environment, allowed) => {
    const { embeds } = buildMessage({ ...base, source: { ...SOURCE, environment } });

    expect(named(embeds[0].fields, 'Environment')).toBe(allowed ? environment : undefined);
  });

  it.each([
    ['https://credebi-abc.vercel.app', true],
    ['https://a', true],
    ['https://a.b-c.d', true],
    [`https://${'a'.repeat(253)}`, true],
    [`https://${'a'.repeat(254)}`, false],
    ['http://credebi.vercel.app', false],
    ['xhttps://credebi.vercel.app', false],
    ['https://credebi.vercel.app/', false],
    ['https://credebi.vercel.app ', false],
    ['https://-credebi.vercel.app', false],
    ['https://credebi.vercel.app-', false],
    ['https://Credebi.vercel.app', false],
    ['https://', false],
  ])('treats the deployment link %j as allowed: %s', (deploymentUrl, allowed) => {
    const { embeds } = buildMessage({ ...base, source: { ...SOURCE, deploymentUrl } });

    expect(named(embeds[0].fields, 'Deployment')).toBe(
      allowed ? `[Deployment](${deploymentUrl})` : undefined,
    );
  });

  it.each([
    ['a', true],
    ['entries.search_failed', true],
    ['a.b.c.d', true],
    ['a_1.b_2', true],
    ['a'.repeat(40), true],
    ['a'.repeat(41), false],
    [`a.${'b'.repeat(41)}`, false],
    ['a.b.c.d.e', false],
    ['A.b', false],
    ['a.B', false],
    ['1a', false],
    ['a.1b', false],
    ['a b', false],
    ['a.', false],
    ['.a', false],
    ['xa/b', false],
    ['a/b', false],
    ['', false],
  ])('treats the log event %j as allowed: %s', (event, allowed) => {
    const { embeds } = buildMessage({ ...base, source: SOURCE, log: { event } });

    expect(named(embeds[0].fields, 'Log event')).toBe(allowed ? `\`${event}\`` : undefined);
  });

  it.each([
    ['Error', 'ECONNREFUSED', '`Error` `ECONNREFUSED`'],
    ['Error', undefined, '`Error`'],
    ['E', 'a', '`E` `a`'],
    ['A'.repeat(40), '_'.repeat(20), `\`${'A'.repeat(40)}\` \`${'_'.repeat(20)}\``],
    ['A'.repeat(41), 'X', undefined],
    ['Error', 'X'.repeat(21), '`Error`'],
    ['Error', '', '`Error`'],
    ['1Error', 'X', undefined],
    ['_Error', 'X', undefined],
    ['my error', 'X', undefined],
    ['Error ', 'X', undefined],
    ['Error', 'a-b', '`Error`'],
    ['Error', ' X', '`Error`'],
    ['Error', 'X ', '`Error`'],
  ])('describes the error %j with the code %j as %j', (name, code, value) => {
    const error = describeError(
      Object.assign(new Error('m'), { name, ...(code === undefined ? {} : { code }) }),
    );

    const { embeds } = buildMessage({ ...base, source: SOURCE, log: { event: 'a.b', error } });

    expect(named(embeds[0].fields, 'Error')).toBe(value);
  });

  it.each([
    ['rent-' + 'a'.repeat(40)],
    ['a'.repeat(41)],
    ['a'.repeat(39)],
    ['g'.repeat(40)],
  ])('leaves out the commit %j, which is not exactly 40 hexadecimal characters', (commit) => {
    const { embeds } = buildMessage({ ...base, source: { ...SOURCE, commit } });

    expect(named(embeds[0].fields, 'Commit')).toBeUndefined();
  });
});

describe('buildMessage, route', () => {
  const input = { event: 'Server errors', count: 3, suppressed: 0, at: AT } as const;
  const routeOf = (routePath: string | undefined) =>
    buildMessage({ ...input, source: { environment: 'production', commit: null, deploymentUrl: null }, log: { event: 'request.failed', routePath } }).embeds[0].fields.find(
      (field) => field.name === 'Route',
    )?.value;

  it.each(['/', '/entries', '/entries/[id]', '/[locale]/(app)/entries/[...rest]', '/api/trpc/[trpc]', '/.well-known/x'])(
    'names the route template %s',
    (route) => {
      expect(routeOf(route)).toBe(`\`${route}\``);
    },
  );

  it.each([
    '/entries?memo=secret',
    '/entries/a b',
    'entries',
    '',
    '//x',
    '/entries/',
    `/${'a'.repeat(100)}`,
    'https://example.com/entries',
    undefined,
  ])('leaves out the route %j', (route) => {
    expect(routeOf(route)).toBeUndefined();
  });

  it('keeps a route of exactly the longest length', () => {
    const route = `/${'a'.repeat(99)}`;

    expect(routeOf(route)).toBe(`\`${route}\``);
  });
});
