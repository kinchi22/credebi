import { describeError, type LogFields, type Logger } from '@repo/core';
import { createTally } from '@repo/core/operational-events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { afterOrAwaited, withOperationalEvents } from './operational-events';

vi.mock('server-only', () => ({}));

const scheduled = vi.hoisted(() => ({
  tasks: [] as (() => Promise<void>)[],
  outsideRequest: false,
}));

vi.mock('next/server', () => ({
  after: (task: () => Promise<void>) => {
    if (scheduled.outsideRequest) throw new Error('`after` was called outside a request scope.');
    scheduled.tasks.push(task);
  },
}));

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const DEPLOYMENT = {
  id: 'dpl_1',
  commit: 'abcdef0123456789abcdef0123456789abcdef01',
  url: 'https://credebi-abc.vercel.app',
};

function setup(alertsWebhook: string | null, tally = createTally(), eventsWebhook: string | null = null) {
  const lines: LogFields[] = [];
  const posted: { url: string; body: string }[] = [];
  const inner: Logger = {
    error: (fields) => {
      lines.push(fields);
    },
    warn: (fields) => {
      lines.push(fields);
    },
    info: (fields) => {
      lines.push(fields);
    },
  };
  const logger = withOperationalEvents(inner, {
    alertsWebhook,
    eventsWebhook,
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
  scheduled.outsideRequest = false;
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
    const options = { alertsWebhook: WEBHOOK, eventsWebhook: null, deployment: DEPLOYMENT };
    const posted: string[] = [];
    const fetchTo = (_: unknown, init?: RequestInit) => {
      posted.push(init?.body as string);
      return Promise.resolve(new Response(null, { status: 204 }));
    };
    const first = withOperationalEvents({ error: () => undefined, warn: () => undefined, info: () => undefined }, { ...options, fetch: fetchTo });
    const second = withOperationalEvents({ error: () => undefined, warn: () => undefined, info: () => undefined }, { ...options, fetch: fetchTo });
    const failure = { event: 'health.probe_unreachable' };

    first.error(failure, 'down');
    second.error(failure, 'down');
    first.error(failure, 'down');
    while (scheduled.tasks.length > 0) await scheduled.tasks.shift()?.();

    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain('2031-05-06T07:08:09.000Z');
  });
});

describe('withOperationalEvents and the events webhook', () => {
  const EVENTS = 'https://discord.com/api/webhooks/2/events';

  function refuse(logger: Logger, times: number) {
    for (let index = 0; index < times; index += 1) {
      logger.warn({ event: 'mcp.access_token_not_live' }, 'not live');
    }
  }

  it('posts a warning to the events webhook when only that one is set', async () => {
    const { logger, posted, flush, fail } = setup(null, createTally(), EVENTS);

    refuse(logger, 20);
    fail();
    fail();
    fail();
    await flush();

    expect(posted.map(({ url }) => url)).toEqual([EVENTS]);
    expect(posted[0]?.body).toContain('Authentication refusals');
  });

  it('posts a Registration to the events webhook, and nowhere without it', async () => {
    const withEvents = setup(WEBHOOK, createTally(), EVENTS);
    withEvents.logger.info({ event: 'auth.user_registered' }, 'A User registered.');
    await withEvents.flush();
    const withoutEvents = setup(WEBHOOK);
    withoutEvents.logger.info({ event: 'auth.user_registered' }, 'A User registered.');
    await withoutEvents.flush();

    expect(withEvents.posted.map(({ url }) => url)).toEqual([EVENTS]);
    expect(withoutEvents.posted).toEqual([]);
  });

  it('posts an Alert to the alerts webhook when only that one is set', async () => {
    const { logger, posted, flush, fail } = setup(WEBHOOK);

    refuse(logger, 20);
    fail();
    fail();
    fail();
    await flush();

    expect(posted.map(({ url }) => url)).toEqual([WEBHOOK]);
  });

  it('routes each severity to its own webhook when both are set', async () => {
    const { logger, posted, flush, fail } = setup(WEBHOOK, createTally(), EVENTS);

    refuse(logger, 20);
    fail();
    fail();
    fail();
    await flush();

    expect(posted.map(({ url }) => url).toSorted()).toEqual([EVENTS, WEBHOOK].toSorted());
  });
});

describe('afterOrAwaited', () => {
  const failure = { event: 'health.probe_unreachable' };

  function wired() {
    const posted: string[] = [];
    const { schedule, settled } = afterOrAwaited();
    const logger = withOperationalEvents(
      { error: () => undefined, warn: () => undefined, info: () => undefined },
      {
        alertsWebhook: WEBHOOK,
        eventsWebhook: null,
        deployment: DEPLOYMENT,
        tally: createTally(),
        schedule,
        fetch: async (_, init) => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          posted.push(init?.body as string);
          return new Response(null, { status: 204 });
        },
      },
    );
    return { logger, settled, posted };
  }

  it('hands the send to after() inside a request scope and awaits nothing', async () => {
    const { logger, settled, posted } = wired();

    for (let index = 0; index < 3; index += 1) logger.error(failure, 'down');
    await settled();

    expect(scheduled.tasks).toHaveLength(1);
    expect(posted).toEqual([]);
  });

  it('lets the caller await the send where there is no request scope', async () => {
    scheduled.outsideRequest = true;
    const { logger, settled, posted } = wired();

    for (let index = 0; index < 3; index += 1) logger.error(failure, 'down');
    expect(posted).toEqual([]);
    await settled();

    expect(posted).toHaveLength(1);
    expect(scheduled.tasks).toEqual([]);
  });

  it('waits for no send twice', async () => {
    scheduled.outsideRequest = true;
    const { logger, settled, posted } = wired();

    for (let index = 0; index < 3; index += 1) logger.error(failure, 'down');
    await settled();
    await settled();

    expect(posted).toHaveLength(1);
  });
});
