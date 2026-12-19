import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeError, type LogFields, type Logger } from '@repo/core';
import { createDiscordWebhook, createTally } from '@repo/core/operational-events';
import { watchedLogger } from './watched-logger';

const RETENTION_NOTE = 'Logs are kept for one hour. Search for the log event now.';

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const COMMIT = 'abcdef0123456789abcdef0123456789abcdef01';
const MINUTE = 60_000;

type Posted = { url: string; body: ReturnType<typeof parse> };

function parse(text: string) {
  return JSON.parse(text) as {
    embeds: {
      title: string;
      description: string;
      color: number;
      timestamp: string;
      fields: { name: string; value: string; inline?: boolean }[];
    }[];
    allowed_mentions: { parse: unknown[] };
  };
}

function connectionError(code: string): ReturnType<typeof describeError> {
  return describeError(Object.assign(new Error('connect failed to 10.0.0.1:5432'), { code }));
}

type Options = {
  reply?: (signal: AbortSignal) => Promise<Response>;
  schedule?: (task: () => Promise<void>) => void;
  timeoutMs?: number;
};

function harness(options: Options = {}) {
  let clock = Date.parse('2027-01-15T08:00:00.000Z');
  const written: { fields: LogFields; message: string }[] = [];
  const posted: Posted[] = [];
  const pending: (() => Promise<void>)[] = [];
  const logger: Logger = {
    error: (fields, message) => {
      written.push({ fields, message });
    },
  };
  const fakeFetch: typeof fetch = (input, init) => {
    posted.push({ url: input as string, body: parse(init?.body as string) });
    const signal = init?.signal as AbortSignal;
    return (options.reply ?? (() => Promise.resolve(new Response(null, { status: 204 }))))(signal);
  };
  const watched = watchedLogger(logger, {
    tally: createTally(),
    delivery: createDiscordWebhook({
      url: WEBHOOK,
      fetch: fakeFetch,
      ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    }),
    schedule:
      options.schedule ??
      ((task) => {
        pending.push(task);
      }),
    now: () => new Date(clock),
    deployment: { id: 'dpl_1', commit: COMMIT, url: 'https://credebi-abc.vercel.app' },
  });
  return {
    watched,
    written,
    posted,
    advance: (milliseconds: number) => {
      clock += milliseconds;
    },
    flush: async () => {
      while (pending.length > 0) await pending.shift()?.();
    },
  };
}

const unreachable = (code = 'ECONNREFUSED') => ({
  event: 'entries.search_failed',
  error: connectionError(code),
});

describe('the wrapped Logger', () => {
  it('writes every line exactly as the inner Logger would', () => {
    const { watched, written } = harness();
    const fields = { event: 'entries.search_failed', error: connectionError('ECONNREFUSED') };

    watched.error(fields, 'The entries could not be read.');
    watched.error({ event: 'anything.else', count: 2 }, 'Something else.');

    expect(written).toEqual([
      { fields, message: 'The entries could not be read.' },
      { fields: { event: 'anything.else', count: 2 }, message: 'Something else.' },
    ]);
  });

  it('sends one Alert on the third connection failure within five minutes', async () => {
    const { watched, posted, advance, flush } = harness();

    watched.error(unreachable(), 'failed');
    advance(MINUTE);
    watched.error(unreachable(), 'failed');
    await flush();
    expect(posted).toEqual([]);

    advance(MINUTE);
    watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(1);
    expect(posted[0]?.url).toBe(WEBHOOK);
    expect(posted[0]?.body).toEqual({
      embeds: [
        {
          title: 'Database unreachable',
          description: 'The app could not reach its database.',
          color: 0xe74c3c,
          timestamp: '2027-01-15T08:02:00.000Z',
          fields: [
            { name: 'Severity', value: 'alert', inline: true },
            { name: 'Environment', value: 'production', inline: true },
            { name: 'Commit', value: '`abcdef0`', inline: true },
            { name: 'Count', value: '3 in 5 minutes', inline: true },
            { name: 'Log event', value: '`entries.search_failed`' },
            { name: 'Error', value: '`Error` `ECONNREFUSED`' },
            { name: 'Logs', value: RETENTION_NOTE },
            { name: 'Deployment', value: '[Deployment](https://credebi-abc.vercel.app)' },
          ],
        },
      ],
      allowed_mentions: { parse: [] },
    });
  });

  it('sends nothing before the third occurrence', async () => {
    const { watched, posted, flush } = harness();

    watched.error(unreachable(), 'failed');
    watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toEqual([]);
  });

  it('sends nothing for three occurrences spread over more than five minutes', async () => {
    const { watched, posted, advance, flush } = harness();

    watched.error(unreachable(), 'failed');
    advance(3 * MINUTE);
    watched.error(unreachable(), 'failed');
    advance(3 * MINUTE);
    watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toEqual([]);
  });

  it('counts an occurrence exactly five minutes old as outside the window', async () => {
    const { watched, posted, advance, flush } = harness();

    watched.error(unreachable(), 'failed');
    advance(2 * MINUTE);
    watched.error(unreachable(), 'failed');
    advance(3 * MINUTE);
    watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toEqual([]);
  });

  it.each([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'EPIPE',
    '57P01',
    '57P02',
    '57P03',
    '53300',
    '08000',
    '08006',
  ])('counts the connection error code %s whatever the log event name', async (code) => {
    const { watched, posted, flush } = harness();

    for (const event of ['a.one', 'b.two', 'c.three']) {
      watched.error({ event, error: connectionError(code) }, 'failed');
    }
    await flush();

    expect(posted).toHaveLength(1);
  });

  it.each(['23505', '42P01', 'ENOENT', '0800', '080000', '09000', ''])(
    'does not count the error code %j',
    async (code) => {
      const { watched, posted, flush } = harness();

      for (let index = 0; index < 5; index += 1) {
        watched.error({ event: 'entries.search_failed', error: connectionError(code) }, 'failed');
      }
      await flush();

      expect(posted).toEqual([]);
    },
  );

  it('counts a failed health probe whatever its error', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error(
        { event: 'health.probe_unreachable', component: 'postgres', error: describeError(new Error('x')) },
        'The health probe could not reach Postgres.',
      );
    }
    await flush();

    expect(posted).toHaveLength(1);
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Log event',
      value: '`health.probe_unreachable`',
    });
  });

  it('sends nothing for lines of any other kind', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 30; index += 1) {
      watched.error({ event: 'request.failed', error: describeError(new Error('boom')) }, 'failed');
      watched.error({ event: 'plain.line' }, 'plain');
    }
    await flush();

    expect(posted).toEqual([]);
  });

  it('suppresses the event for an hour after sending and reports how many were suppressed', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();
    expect(posted).toHaveLength(1);

    for (let index = 0; index < 4; index += 1) {
      advance(10 * MINUTE);
      watched.error(unreachable(), 'failed');
    }
    await flush();
    expect(posted).toHaveLength(1);

    advance(20 * MINUTE);
    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(2);
    const fields = posted[1]?.body.embeds[0]?.fields;
    expect(fields).toContainEqual({ name: 'Suppressed', value: '4', inline: true });
    expect(fields).toContainEqual({ name: 'Count', value: '3 in 5 minutes', inline: true });
  });

  it('stays suppressed just before the hour has passed', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();
    advance(60 * MINUTE - 1);
    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(1);
  });

  it('omits the suppressed count when nothing was suppressed', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    const names = posted[0]?.body.embeds[0]?.fields.map((field) => field.name);
    expect(names).not.toContain('Suppressed');
  });

  it('suppresses for an hour even when Discord refused the message', async () => {
    const { watched, posted, advance, flush, written } = harness({
      reply: () => Promise.resolve(new Response('no', { status: 500 })),
    });

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();
    advance(30 * MINUTE);
    for (let index = 0; index < 5; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(1);
    expect(written.filter(({ fields }) => fields.event === 'operational_events.delivery_failed')).toHaveLength(1);
  });

  it('makes a single attempt and logs the refusal without it counting', async () => {
    const { watched, posted, written, flush } = harness({
      reply: () => Promise.resolve(new Response('no', { status: 429 })),
    });

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(1);
    const failure = written.find(({ fields }) => fields.event === 'operational_events.delivery_failed');
    expect(failure?.fields['error']).toEqual({ name: 'Error', message: 'Discord answered 429.' });
  });

  it('logs a delivery that fails to connect and never throws to the caller', async () => {
    const { watched, written, flush } = harness({
      reply: () => Promise.reject(new TypeError('fetch failed')),
    });

    for (let index = 0; index < 3; index += 1) {
      expect(() => {
        watched.error(unreachable(), 'failed');
      }).not.toThrow();
    }
    await flush();

    expect(written.map(({ fields }) => fields.event)).toContain('operational_events.delivery_failed');
  });

  it('gives up on a delivery that does not answer in time, once and without a retry', async () => {
    const { watched, posted, written, flush } = harness({
      timeoutMs: 20,
      reply: (signal) =>
        new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () => {
            reject(signal.reason as Error);
          });
        }),
    });

    for (let index = 0; index < 3; index += 1) watched.error(unreachable(), 'failed');
    await flush();

    expect(posted).toHaveLength(1);
    const failure = written.find(({ fields }) => fields.event === 'operational_events.delivery_failed');
    expect(failure?.fields['error']).toMatchObject({ name: 'TimeoutError' });
  });

  it('logs an error raised while scheduling and never raises it to the caller', () => {
    const { watched, written } = harness({
      schedule: () => {
        throw new Error('outside a request scope');
      },
    });

    for (let index = 0; index < 3; index += 1) {
      expect(() => {
        watched.error(unreachable(), 'failed');
      }).not.toThrow();
    }

    const failure = written.find(({ fields }) => fields.event === 'operational_events.delivery_failed');
    expect(failure?.fields['error']).toEqual({ name: 'Error', message: 'outside a request scope' });
  });

  it('never carries an error message, path, id or User data into the payload', async () => {
    const { watched, posted, flush } = harness();
    const secret = 'memo: rent 1,200,000 for 00000000-0000-7000-8000-000000000000 /entries/abc?q=1';

    for (let index = 0; index < 3; index += 1) {
      watched.error(
        {
          event: 'entries.search_failed',
          memo: secret,
          path: '/entries/abc?q=1',
          error: describeError(Object.assign(new Error(secret), { code: 'ECONNREFUSED' })),
        },
        secret,
      );
    }
    await flush();

    const text = JSON.stringify(posted[0]?.body);
    expect(text).not.toContain('rent');
    expect(text).not.toContain('entries/abc');
    expect(text).not.toContain('00000000-0000');
    expect(text).not.toContain('10.0.0.1');
  });

  it('leaves out a log event name or error name outside the allowed shape', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error(
        {
          event: 'Rent paid to /entries/abc',
          error: describeError(
            Object.assign(new Error('x'), { name: 'my memo here', code: 'ECONNREFUSED' }),
          ),
        },
        'failed',
      );
    }
    await flush();

    expect(posted[0]?.body.embeds[0]?.fields.map((field) => field.name)).toEqual([
      'Severity',
      'Environment',
      'Commit',
      'Count',
      'Logs',
      'Deployment',
    ]);
  });
});

describe('watchedLogger when sending is off', () => {
  it('returns the Logger it was given', () => {
    const inner: Logger = { error: () => undefined };

    const logger = watchedLogger(inner, {
      delivery: null,
      deployment: { id: null, commit: null, url: null },
      schedule: () => undefined,
    });

    expect(logger).toBe(inner);
  });
});

describe('watchedLogger defaults', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shares its counts between instances and stamps the current time', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2031-05-06T07:08:09.000Z'));
    const posted: unknown[] = [];
    const tasks: (() => Promise<void>)[] = [];
    const options = {
      delivery: (message: unknown) => {
        posted.push(message);
        return Promise.resolve();
      },
      deployment: { id: null, commit: null, url: null },
      schedule: (task: () => Promise<void>) => {
        tasks.push(task);
      },
    };
    const failure = { event: 'health.probe_unreachable' };
    const first = watchedLogger({ error: () => undefined }, options);
    const second = watchedLogger({ error: () => undefined }, options);

    first.error(failure, 'down');
    second.error(failure, 'down');
    first.error(failure, 'down');
    for (const task of tasks) await task();

    expect(posted).toHaveLength(1);
    expect(JSON.stringify(posted[0])).toContain('2031-05-06T07:08:09.000Z');
  });
});
