import { describe, expect, it } from 'vitest';
import { playwrightConfigFor } from './playwright-config';

describe('the E2E liveness configuration', () => {
  it('limits action waits and never stops early when liveness is requested', () => {
    const config = playwrightConfigFor({ E2E_LIVENESS: '1', E2E_BASE_URL: 'http://127.0.0.1:4321' });

    expect(config.use?.actionTimeout).toBe(1000);
    expect(config.maxFailures).toBe(0);
    expect(config.globalTimeout).toBe(0);
    expect(config.timeout).toBeUndefined();
  });

  it('shortens the assertion timeout under liveness to two seconds when none is set', () => {
    const config = playwrightConfigFor({ E2E_LIVENESS: '1' });

    expect(config.expect?.timeout).toBe(2000);
  });

  it('shortens only the assertion timeout under liveness when one is set', () => {
    const config = playwrightConfigFor({ E2E_LIVENESS: '1', E2E_LIVENESS_EXPECT_TIMEOUT: '1000' });

    expect(config.expect?.timeout).toBe(1000);
    expect(config.timeout).toBeUndefined();
    expect(config.use?.actionTimeout).toBe(1000);
    expect(config.use?.navigationTimeout).toBeUndefined();
  });

  it.each([
    { mode: 'local', env: {} },
    { mode: 'strict CI', env: { CI: 'true' } },
    { mode: 'advisory', env: { CI: 'true', E2E_ADVISORY: '1' } },
  ])('ignores the liveness assertion timeout in $mode runs', ({ env }) => {
    const config = playwrightConfigFor({ ...env, E2E_LIVENESS_EXPECT_TIMEOUT: '1000' });

    expect(config.expect).toBeUndefined();
  });

  it.each(['abc', '0', '-5', '1.5', '2s'])(
    'refuses the liveness assertion timeout "%s"',
    (value) => {
      expect(() =>
        playwrightConfigFor({ E2E_LIVENESS: '1', E2E_LIVENESS_EXPECT_TIMEOUT: value }),
      ).toThrow(/E2E_LIVENESS_EXPECT_TIMEOUT/);
    },
  );

  it.each([
    { mode: 'local', env: {} },
    { mode: 'external', env: { E2E_BASE_URL: 'https://example.com' } },
  ])('keeps the default action timeout and worker count for $mode app tests', ({ env }) => {
    const config = playwrightConfigFor(env);

    expect(config.workers).toBeUndefined();
    expect(config.use?.actionTimeout).toBeUndefined();
  });
});

describe('the strict and advisory E2E configuration', () => {
  it('retries a failing test twice in CI, stops after ten tests fail every attempt or after 28 minutes, keeps the traces of failed attempts and retries and writes a blob report for merging', () => {
    const config = playwrightConfigFor({ CI: 'true' });

    expect(config.retries).toBe(2);
    expect(config.use?.trace).toEqual({
      mode: 'retain-on-failure-and-retries',
      snapshots: false,
      screenshots: false,
    });
    expect(config.maxFailures).toBe(10);
    expect(config.globalTimeout).toBe(28 * 60_000);
    expect(config.reporter).toEqual([['github'], ['blob']]);
  });

  it('runs each test once outside CI and lists the results', () => {
    const config = playwrightConfigFor({});

    expect(config.retries).toBe(0);
    expect(config.maxFailures).toBe(0);
    expect(config.globalTimeout).toBe(0);
    expect(config.use?.trace).toBe('on-first-retry');
    expect(config.reporter).toEqual([['list']]);
  });

  it.each([
    { mode: 'a liveness run in CI', env: { CI: 'true', E2E_LIVENESS: '1' } },
    { mode: 'a run in CI against a deployment', env: { CI: 'true', E2E_BASE_URL: 'https://example.com' } },
  ])('records a trace only on the first retry in $mode', ({ env }) => {
    expect(playwrightConfigFor(env).use?.trace).toBe('on-first-retry');
  });

  it.each([
    { mode: 'CI', env: { CI: 'true' }, reporter: [['github'], ['html', { open: 'never' }], ['json']], globalTimeout: 15 * 60_000 },
    { mode: 'local', env: {}, reporter: [['list'], ['html', { open: 'never' }], ['json']], globalTimeout: 0 },
  ])(
    'runs every advisory test once in $mode, never stopping on a failure, keeps its first failed trace and writes HTML and JSON reports',
    ({ env, reporter, globalTimeout }) => {
      const config = playwrightConfigFor({ ...env, E2E_ADVISORY: '1' });

      expect(config.retries).toBe(0);
      expect(config.use?.trace).toBe('retain-on-first-failure');
      expect(config.maxFailures).toBe(0);
      expect(config.globalTimeout).toBe(globalTimeout);
      expect(config.reporter).toEqual(reporter);
    },
  );

  it('stops an existing-specs shard through Playwright after 28 minutes and the Feature-specs leg after 15', () => {
    const shard = playwrightConfigFor({ CI: 'true', E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' });
    const feature = playwrightConfigFor({ CI: 'true', E2E_ADVISORY: '1' });

    expect(shard.globalTimeout).toBe(28 * 60_000);
    expect(feature.globalTimeout).toBe(15 * 60_000);
    expect(shard.maxFailures).toBe(0);
    expect(shard.retries).toBe(0);
    expect(feature.maxFailures).toBe(0);
    expect(feature.retries).toBe(0);
    expect(shard.reporter).toEqual([['github'], ['blob']]);
    expect(feature.reporter).toEqual([['github'], ['html', { open: 'never' }], ['json']]);

    const others = [
      playwrightConfigFor({ CI: 'true', E2E_ADVISORY_SHARD: '1' }),
      playwrightConfigFor({ E2E_ADVISORY_SHARD: '1' }),
      playwrightConfigFor({ E2E_ADVISORY: '1', E2E_LIVENESS: '1' }),
    ];
    expect(others.map((config) => config.globalTimeout)).toEqual([28 * 60_000, 0, 0]);
  });

  it.each([
    { mode: 'a Feature-specs leg', env: { CI: 'true', E2E_ADVISORY: '1' } },
    { mode: 'an existing-specs shard', env: { CI: 'true', E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' } },
    { mode: 'a local advisory run', env: { E2E_ADVISORY: '1' } },
    { mode: 'a local advisory shard', env: { E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' } },
  ])('waits at most 10 seconds for an action in $mode', ({ env }) => {
    expect(playwrightConfigFor(env).use?.actionTimeout).toBe(10_000);
  });

  it.each([
    { mode: 'the strict build', env: { CI: 'true' } },
    { mode: 'a local run', env: {} },
    { mode: 'a strict shard flag without advisory', env: { CI: 'true', E2E_ADVISORY_SHARD: '1' } },
  ])('keeps the default action wait in $mode', ({ env }) => {
    expect(playwrightConfigFor(env).use?.actionTimeout).toBeUndefined();
  });

  it('keeps the one second action wait of the liveness run even when advisory is set', () => {
    expect(playwrightConfigFor({ E2E_LIVENESS: '1', E2E_ADVISORY: '1' }).use?.actionTimeout).toBe(1000);
  });

  it('keeps the ordinary test and assertion waits, workers and server start for advisory app tests', () => {
    const strict = playwrightConfigFor({ CI: 'true' });
    const advisory = playwrightConfigFor({ CI: 'true', E2E_ADVISORY: '1' });

    expect(advisory.workers).toBe(strict.workers);
    expect(advisory.timeout).toBe(strict.timeout);
    expect(advisory.expect).toEqual(strict.expect);
    expect(advisory.webServer).toEqual(strict.webServer);
  });
});

describe('the worker count', () => {
  it.each([
    { mode: 'the strict build', env: { CI: 'true' } },
    { mode: 'a Feature-specs leg', env: { CI: 'true', E2E_ADVISORY: '1' } },
    { mode: 'an existing-specs shard', env: { CI: 'true', E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' } },
  ])('is two in $mode', ({ env }) => {
    expect(playwrightConfigFor(env).workers).toBe(2);
  });

  it.each([
    { mode: 'a local advisory run', env: { E2E_ADVISORY: '1' } },
    { mode: 'a local advisory shard', env: { E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' } },
    { mode: 'a liveness run in CI', env: { CI: 'true', E2E_LIVENESS: '1' } },
    { mode: 'a run in CI against a deployment', env: { CI: 'true', E2E_BASE_URL: 'https://example.com' } },
  ])("is left to Playwright's default in $mode", ({ env }) => {
    expect(playwrightConfigFor(env).workers).toBeUndefined();
  });
});

describe('the server the specs start', () => {
  const modes = [
    { mode: 'a local run', env: {} },
    { mode: 'the strict build', env: { CI: 'true' } },
    { mode: 'a Feature-specs leg', env: { CI: 'true', E2E_ADVISORY: '1' } },
    { mode: 'an existing-specs shard', env: { CI: 'true', E2E_ADVISORY: '1', E2E_ADVISORY_SHARD: '1' } },
    { mode: 'a liveness run', env: { E2E_LIVENESS: '1' } },
  ];

  it('keeps an idle connection open for longer than a run of any mode can last', () => {
    const configs = modes.map(({ env }) => playwrightConfigFor(env));
    const longestRun = Math.max(...configs.map((config) => config.globalTimeout ?? 0));

    for (const config of configs) {
      const command = [config.webServer].flat()[0]?.command ?? '';
      const keepAlive = Number(/ --keepAliveTimeout (\d+)$/.exec(command)?.[1]);

      expect(keepAlive).toBeGreaterThan(longestRun);
    }
  });
});
