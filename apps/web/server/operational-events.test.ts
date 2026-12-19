import { describeError, type LogFields, type Logger } from '@repo/core';
import { createTally } from '@repo/core/operational-events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withOperationalEvents } from './operational-events';

vi.mock('server-only', () => ({}));

const scheduled = vi.hoisted(() => ({ tasks: [] as (() => Promise<void>)[] }));

vi.mock('next/server', () => ({
  after: (task: () => Promise<void>) => {
    scheduled.tasks.push(task);
  },
}));

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const DEPLOYMENT = {
  id: 'dpl_1',
  commit: 'abcdef0123456789abcdef0123456789abcdef01',
  url: 'https://credebi-abc.vercel.app',
};

function setup(alertsWebhook: string | null, tally = createTally()) {
  const lines: LogFields[] = [];
  const posted: { url: string; body: string }[] = [];
  const inner: Logger = {
    error: (fields) => {
      lines.push(fields);
    },
  };
  const logger = withOperationalEvents(inner, {
    alertsWebhook,
    deployment: DEPLOYMENT,
    tally,
    fetch: (input, init) => {
      posted.push({ url: input as string, body: init?.body as string });
      return Promise.resolve(new Response(null, { status: 204 }));
    },
  });
  const fail = () => {
    logger.error({ event: 'health.probe_unreachable', error: describeError(new Error('x')) }, 'down');
  };
  const flush = async () => {
    while (scheduled.tasks.length > 0) await scheduled.tasks.shift()?.();
  };
  return { inner, logger, lines, posted, fail, flush };
}

afterEach(() => {
  scheduled.tasks.length = 0;
  vi.useRealTimers();
});

describe('withOperationalEvents', () => {
  it('returns the Logger itself when sending is off', () => {
    const { inner, logger } = setup(null);

    expect(logger).toBe(inner);
  });

  it('posts to the webhook only after the call returns, through after()', async () => {
    const { lines, posted, fail, flush } = setup(WEBHOOK);

    fail();
    fail();
    fail();

    expect(lines).toHaveLength(3);
    expect(posted).toEqual([]);
    expect(scheduled.tasks).toHaveLength(1);

    await flush();

    expect(posted).toHaveLength(1);
    expect(posted[0]?.url).toBe(WEBHOOK);
    expect(posted[0]?.body).toContain('[Deployment](https://credebi-abc.vercel.app)');
    expect(posted[0]?.body).toContain('`abcdef0`');
    expect(posted[0]?.body).toContain('"production"');
  });

  it('shares its counts between Loggers built apart and stamps the current time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2031-05-06T07:08:09.000Z'));
    const options = { alertsWebhook: WEBHOOK, deployment: DEPLOYMENT };
    const posted: string[] = [];
    const fetchTo = (_: unknown, init?: RequestInit) => {
      posted.push(init?.body as string);
      return Promise.resolve(new Response(null, { status: 204 }));
    };
    const first = withOperationalEvents({ error: () => undefined }, { ...options, fetch: fetchTo });
    const second = withOperationalEvents({ error: () => undefined }, { ...options, fetch: fetchTo });
    const failure = { event: 'health.probe_unreachable' };

    first.error(failure, 'down');
    second.error(failure, 'down');
    first.error(failure, 'down');
    while (scheduled.tasks.length > 0) await scheduled.tasks.shift()?.();

    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain('2031-05-06T07:08:09.000Z');
  });
});
