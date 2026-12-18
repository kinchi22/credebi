import { describe, expect, it, vi } from 'vitest';
import {
  CATALOG,
  main,
  notify,
  report,
  type Dependencies,
  type Webhooks,
  type OperationalEvent,
} from '../discord-notify';

const WEBHOOKS = {
  alerts: 'https://discord.test/alerts',
  events: 'https://discord.test/events',
  test: 'https://discord.test/test',
};

const EVENT: OperationalEvent = {
  event: 'Candidate smoke failed',
  severity: 'alert',
  summary: 'Candidate smoke failed on the Production deployment.',
  runUrl: 'https://github.com/owner/repo/actions/runs/123',
  deploymentUrl: 'https://candidate.vercel.app',
  sha: 'abc1234',
  environment: 'production',
};

type Call = { url: string; body: unknown };

function reply(status: number, body: unknown = {}): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), { status });
}

function harness(responses: (Response | Error)[], webhooks: Webhooks = WEBHOOKS) {
  const calls: Call[] = [];
  const waits: number[] = [];
  let clock = 1_800_000_000_000;
  const queue = [...responses];
  const dependencies: Dependencies = {
    webhooks,
    fetch: (input, init) => {
      calls.push({ url: input as string, body: JSON.parse(init?.body as string) });
      const next = queue.shift() ?? reply(204);
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    },
    wait: (milliseconds) => {
      waits.push(milliseconds);
      clock += milliseconds;
      return Promise.resolve();
    },
    now: () => clock,
  };
  return {
    calls,
    waits,
    dependencies,
    advance: (milliseconds: number) => {
      clock += milliseconds;
    },
  };
}

describe('Discord notifier message', () => {
  it('posts one embed carrying only the allowed fields', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome.status).toBe('delivered');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({
      embeds: [
        {
          title: 'Candidate smoke failed',
          description: 'Candidate smoke failed on the Production deployment.',
          color: 0xe74c3c,
          timestamp: '2027-01-15T08:00:00.000Z',
          fields: [
            { name: 'Severity', value: 'alert', inline: true },
            { name: 'Environment', value: 'production', inline: true },
            { name: 'Commit', value: '`abc1234`', inline: true },
            { name: 'Run', value: '[GitHub run](https://github.com/owner/repo/actions/runs/123)' },
            { name: 'Deployment', value: '[Deployment](https://candidate.vercel.app)' },
          ],
        },
      ],
      allowed_mentions: { parse: [] },
    });
  });

  it('omits the deployment link when there is none and colours info differently', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    await notify(
      { ...EVENT, event: 'Promotion completed', severity: 'info', deploymentUrl: undefined },
      dependencies,
    );
    const embed = (calls[0]?.body as { embeds: { color: number; fields: { name: string }[] }[] }).embeds[0];
    expect(embed?.color).toBe(0x3498db);
    expect(embed?.fields.map((field) => field.name)).toEqual(['Severity', 'Environment', 'Commit', 'Run']);
  });
});

describe('Discord notifier routing', () => {
  it('sends an alert to the alerts webhook only', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    await notify(EVENT, dependencies);
    expect(calls.map((call) => call.url)).toEqual([WEBHOOKS.alerts]);
  });

  it('sends info to the events webhook only', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    await notify({ ...EVENT, event: 'Production migration applied', severity: 'info' }, dependencies);
    expect(calls.map((call) => call.url)).toEqual([WEBHOOKS.events]);
  });

  it('sends a test event to the test webhook only', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    await notify({ ...EVENT, destination: 'test' }, dependencies);
    expect(calls.map((call) => call.url)).toEqual([WEBHOOKS.test]);
  });
});

describe('Discord notifier delivery', () => {
  it('waits for retry_after on a 429 and then delivers', async () => {
    const { calls, waits, dependencies } = harness([reply(429, { retry_after: 2.5 }), reply(204)]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome).toMatchObject({ status: 'delivered', attempts: 2 });
    expect(waits).toEqual([2500]);
    expect(calls).toHaveLength(2);
  });

  it('stops after 3 attempts with a warning', async () => {
    const { calls, dependencies } = harness([reply(500), reply(500), reply(500), reply(204)]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome).toMatchObject({ status: 'warned', attempts: 3 });
    expect(calls).toHaveLength(3);
    expect(report(outcome)).toMatch(/^::warning::/);
  });

  it('does not wait after the last attempt', async () => {
    const { waits, dependencies } = harness([reply(500), reply(500), reply(500)]);
    await notify(EVENT, dependencies);
    expect(waits).toHaveLength(2);
  });

  it('gives up when retry_after exceeds the remaining budget', async () => {
    const { calls, dependencies } = harness([reply(429, { retry_after: 31 }), reply(204)]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome).toMatchObject({ status: 'warned', attempts: 1 });
    expect(calls).toHaveLength(1);
  });

  it('keeps attempts and time waited within 30 seconds', async () => {
    const { calls, waits, dependencies, advance } = harness([
      reply(429, { retry_after: 20 }),
      reply(429, { retry_after: 20 }),
      reply(429, { retry_after: 20 }),
    ]);
    const original = dependencies.fetch;
    dependencies.fetch = (input, init) => {
      advance(5_000);
      return original(input, init);
    };
    const outcome = await notify(EVENT, dependencies);
    expect(outcome.status).toBe('warned');
    expect(calls.length).toBeLessThanOrEqual(3);
    const elapsed = calls.length * 5_000 + waits.reduce((sum, wait) => sum + wait, 0);
    expect(elapsed).toBeLessThanOrEqual(30_000);
  });

  it('sends every request with an abort signal that has not fired', async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    const { dependencies } = harness([reply(500), reply(204)]);
    const original = dependencies.fetch;
    dependencies.fetch = (input, init) => {
      signals.push(init?.signal);
      return original(input, init);
    };
    await notify(EVENT, dependencies);
    expect(signals).toHaveLength(2);
    for (const signal of signals) {
      expect(signal).toBeInstanceOf(AbortSignal);
      expect(signal?.aborted).toBe(false);
    }
  });

  it('aborts a request that never answers once its time is up', async () => {
    const { dependencies } = harness([]);
    dependencies.fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason as Error);
        });
      });
    const realTimeout = AbortSignal.timeout.bind(AbortSignal);
    const requested: number[] = [];
    AbortSignal.timeout = (milliseconds: number) => {
      requested.push(milliseconds);
      return realTimeout(1);
    };
    try {
      const outcome = await notify(EVENT, dependencies);
      expect(outcome).toMatchObject({ status: 'warned', attempts: 3 });
      expect(report(outcome)).toContain('did not answer in time');
      expect(Math.max(...requested)).toBeLessThanOrEqual(10_000);
    } finally {
      AbortSignal.timeout = realTimeout;
    }
  });

  it('bounds each request timeout by the time left in the budget', async () => {
    const { dependencies, advance, waits } = harness([reply(500), reply(500), reply(204)]);
    const original = dependencies.fetch;
    let first = true;
    dependencies.fetch = (input, init) => {
      if (first) advance(24_000);
      first = false;
      return original(input, init);
    };
    const requested: number[] = [];
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation((milliseconds: number) => {
      requested.push(milliseconds);
      return new AbortController().signal;
    });
    try {
      await notify(EVENT, dependencies);
    } finally {
      spy.mockRestore();
    }
    expect(requested[0]).toBe(10_000);
    const left = 30_000 - 24_000 - (waits[0] ?? 0);
    expect(requested[1]).toBeLessThanOrEqual(left);
    expect(requested[1]).toBeGreaterThan(0);
  });

  it('retries a network failure and then delivers', async () => {
    const { dependencies } = harness([new Error('connection reset'), reply(204)]);
    expect(await notify(EVENT, dependencies)).toMatchObject({ status: 'delivered', attempts: 2 });
  });

  it('reports a timeout as a warning', async () => {
    const timeout = new DOMException('timed out', 'TimeoutError');
    const { dependencies } = harness([timeout, timeout, timeout]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome).toMatchObject({ status: 'warned', attempts: 3 });
    expect(report(outcome)).toContain('did not answer in time');
  });

  it('does not retry a client error other than 429', async () => {
    const { calls, dependencies } = harness([reply(404), reply(204)]);
    const outcome = await notify(EVENT, dependencies);
    expect(outcome).toMatchObject({ status: 'warned', attempts: 1 });
    expect(calls).toHaveLength(1);
  });

  it('never puts the webhook URL in a warning', async () => {
    const { dependencies } = harness([reply(500), reply(500), reply(500)]);
    const outcome = await notify(EVENT, dependencies);
    expect(report(outcome)).not.toContain('discord.test');
  });
});

describe('Discord notifier missing secret', () => {
  it('skips with a notice and no request', async () => {
    const { calls, dependencies } = harness([], { ...WEBHOOKS, alerts: undefined });
    const outcome = await notify(EVENT, dependencies);
    expect(outcome.status).toBe('skipped');
    expect(calls).toHaveLength(0);
    expect(report(outcome)).toBe('::notice::DISCORD_ALERTS_WEBHOOK_URL is not set; no message was sent.');
  });

  it('treats an empty secret as missing', async () => {
    const { calls, dependencies } = harness([], { ...WEBHOOKS, events: '' });
    const outcome = await notify({ ...EVENT, event: 'Promotion completed', severity: 'info' }, dependencies);
    expect(outcome.status).toBe('skipped');
    expect(calls).toHaveLength(0);
  });
});

describe('Discord notifier refusals', () => {
  it.each([
    ['a summary with a URL', { summary: 'See https://evil.test/x?token=abc' }],
    ['a summary with a mention', { summary: 'Ping @everyone now' }],
    ['a summary with a long token', { summary: `Failed with ${'a1'.repeat(20)}` }],
    ['a summary with markdown', { summary: 'Failed [link](x)' }],
    ['an empty summary', { summary: '' }],
    ['an overlong summary', { summary: 'a '.repeat(80) }],
    ['a run link with a query', { runUrl: 'https://github.com/owner/repo/actions/runs/1?token=abc' }],
    ['a run link off GitHub', { runUrl: 'https://evil.test/owner/repo/actions/runs/1' }],
    ['a deployment link with a query', { deploymentUrl: 'https://a.vercel.app/?token=abc' }],
    ['a deployment link with a path', { deploymentUrl: 'https://a.vercel.app/path' }],
    ['a deployment link over HTTP', { deploymentUrl: 'http://a.vercel.app' }],
    ['a long commit SHA', { sha: 'a'.repeat(40) }],
    ['a commit subject as the SHA', { sha: 'fix the thing' }],
    ['an unknown event', { event: 'Something else' }],
    ['a severity that differs from the catalog', { severity: 'info' }],
    ['a free-text environment', { environment: 'Production DB url' }],
  ])('refuses %s without sending', async (_name, change) => {
    const { calls, dependencies } = harness([reply(204)]);
    const outcome = await notify({ ...EVENT, ...change }, dependencies);
    expect(outcome.status).toBe('refused');
    expect(calls).toHaveLength(0);
  });

  it('refuses a name that only inherits from Object', async () => {
    const { dependencies } = harness([]);
    expect((await notify({ ...EVENT, event: 'constructor' }, dependencies)).status).toBe('refused');
  });
});

describe('Discord notifier command line', () => {
  const env = {
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_RUN_ID: '9',
    GITHUB_SHA: 'abcdef1234567890',
    DISCORD_ALERTS_WEBHOOK_URL: WEBHOOKS.alerts,
    DISCORD_TEST_WEBHOOK_URL: WEBHOOKS.test,
  };

  it('posts an event built from the arguments and the run environment', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    const { webhooks: _unused, ...rest } = dependencies;
    const lines = await main(
      ['--event', 'Release workflow failed', '--severity', 'alert', '--summary', 'The release workflow failed.', '--sha', '7654321'],
      env,
      rest,
    );
    expect(lines).toEqual([]);
    expect(calls[0]?.url).toBe(WEBHOOKS.alerts);
    const embed = (calls[0]?.body as { embeds: { fields: { value: string }[] }[] }).embeds[0];
    expect(embed?.fields.map((field) => field.value)).toContain('`7654321`');
    expect(embed?.fields.map((field) => field.value)).toContain('[GitHub run](https://github.com/owner/repo/actions/runs/9)');
  });

  it('delivers a failed Deployment Check to the alerts webhook naming the check', async () => {
    const { calls, dependencies } = harness([reply(204)]);
    const { webhooks: _unused, ...rest } = dependencies;
    const lines = await main(
      ['--event', 'Deployment Check failed', '--severity', 'alert', '--summary', 'E2E build failed on main', '--environment', 'production', '--sha', '0123456'],
      env,
      rest,
    );
    expect(lines).toEqual([]);
    expect(calls.map((call) => call.url)).toEqual([WEBHOOKS.alerts]);
    const embed = (calls[0]?.body as { embeds: { title: string; description: string }[] }).embeds[0];
    expect(embed?.title).toBe('Deployment Check failed');
    expect(embed?.description).toContain('E2E build failed on main');
  });

  it('names the commit it is given and never the workflow commit', async () => {
    const { calls, dependencies } = harness([reply(204), reply(204), reply(204)]);
    const { webhooks: _unused, ...rest } = dependencies;
    const base = ['--event', 'Candidate smoke failed', '--severity', 'alert', '--summary', 'The candidate smoke run failed.'];
    await main([...base, '--sha', '1234abc'], env, rest);
    await main([...base, '--sha', ''], env, rest);
    await main(base, env, rest);
    const commits = calls.map((call) => {
      const embed = (call.body as { embeds: { fields: { name: string; value: string }[] }[] }).embeds[0];
      return embed?.fields.find((field) => field.name === 'Commit')?.value;
    });
    expect(commits).toEqual(['`1234abc`', undefined, undefined]);
    expect(JSON.stringify(calls)).not.toContain('abcdef1');
  });

  it('prints a notice for a missing secret and a warning for a refusal', async () => {
    const { dependencies } = harness([]);
    const { webhooks: _unused, ...rest } = dependencies;
    const skipped = await main(
      ['--event', 'Promotion completed', '--severity', 'info', '--summary', 'Done.'],
      env,
      rest,
    );
    expect(skipped).toEqual(['::notice::DISCORD_EVENTS_WEBHOOK_URL is not set; no message was sent.']);
    const refused = await main(
      ['--event', 'Promotion completed', '--severity', 'info', '--summary', 'http://x'],
      env,
      rest,
    );
    expect(refused).toEqual(['::warning::Discord notification: The summary is outside the allowed shape.']);
  });

  it('sends a sample of every catalog event to the test webhook only', async () => {
    const { calls, dependencies } = harness([]);
    const { webhooks: _unused, ...rest } = dependencies;
    const lines = await main(['--sample'], { ...env, DISCORD_ALERTS_WEBHOOK_URL: 'https://discord.test/never' }, rest);
    expect(lines).toEqual([]);
    expect(new Set(calls.map((call) => call.url))).toEqual(new Set([WEBHOOKS.test]));
    const titles = calls.map((call) => (call.body as { embeds: { title: string }[] }).embeds[0]?.title);
    expect(titles).toEqual(Object.keys(CATALOG));
  });
});
