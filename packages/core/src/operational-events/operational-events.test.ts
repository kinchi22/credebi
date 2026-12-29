import { describe, expect, it } from 'vitest';
import { describeError } from '../logging/domain/describe-error';
import { type LogFields, type Logger } from '../logging/ports/logger';
import { createDiscordWebhook } from './adapters/discord-webhook';
import { createOperationalEventLogger } from './application/operational-event-logger';
import { createTally } from './domain/tally';

const RETENTION_NOTE = 'Logs are kept for one hour. Search for the log event now.';

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const EVENTS_WEBHOOK = 'https://discord.com/api/webhooks/2/events';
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
  only?: 'alert' | 'events';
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
    warn: (fields, message) => {
      written.push({ fields, message });
    },
    info: (fields, message) => {
      written.push({ fields, message });
    },
  };
  const fakeFetch: typeof fetch = (input, init) => {
    posted.push({ url: input as string, body: parse(init?.body as string) });
    const signal = init?.signal as AbortSignal;
    return (options.reply ?? (() => Promise.resolve(new Response(null, { status: 204 }))))(signal);
  };
  const watched = createOperationalEventLogger({
    logger,
    tally: createTally(),
    deliveries: {
      ...(options.only === 'events'
        ? {}
        : {
            alert: createDiscordWebhook({
              url: WEBHOOK,
              fetch: fakeFetch,
              ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
            }),
          }),
      ...(options.only === 'alert'
        ? {}
        : {
            warning: createDiscordWebhook({ url: EVENTS_WEBHOOK, fetch: fakeFetch }),
            info: createDiscordWebhook({ url: EVENTS_WEBHOOK, fetch: fakeFetch }),
          }),
    },
    schedule:
      options.schedule ??
      ((task) => {
        pending.push(task);
      }),
    now: () => new Date(clock),
    source: {
      environment: 'production',
      commit: COMMIT,
      deploymentUrl: 'https://credebi-abc.vercel.app',
    },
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
    'does not count the error code %j as the database',
    async (code) => {
      const { watched, posted, flush } = harness();

      for (let index = 0; index < 5; index += 1) {
        watched.error({ event: 'entries.search_failed', error: connectionError(code) }, 'failed');
      }
      await flush();

      expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Server errors']);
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

  it.each([
    ['auth.google_discovery_failed', 'Google sign-in unavailable', 3],
    ['auth.google_exchange_failed', 'Google sign-in unavailable', 3],
    ['message_to_the_owner.delivery_failed', 'Message delivery failed', 1],
  ])('counts a connection error on the line %s as %s alone', async (event, title, threshold) => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < threshold; index += 1) {
      watched.error({ event, error: connectionError('ENOTFOUND') }, 'failed');
    }
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual([title]);
  });

  it('sends Stored data invalid on the first stored record that breaks a rule', async () => {
    const { watched, posted, flush } = harness();

    watched.error(
      { event: 'entries.stored_entry_invalid', entryId: 'abc', error: describeError(new Error('memo')) },
      'A stored Entry broke a rule.',
    );
    await flush();

    expect(posted).toHaveLength(1);
    expect(posted[0]?.body.embeds[0]?.title).toBe('Stored data invalid');
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Log event',
      value: '`entries.stored_entry_invalid`',
    });
  });

  it.each([
    'accounts.stored_account_invalid',
    'accounts.stored_account_unplaced',
    'accounts.stored_group_invalid',
    'charts.stored_chart_view_invalid',
    'settings.stored_settings_invalid',
  ])('classifies the line %s as Stored data invalid', async (event) => {
    const { watched, posted, flush } = harness();

    watched.error({ event }, 'broken');
    await flush();

    expect(posted[0]?.body.embeds[0]?.title).toBe('Stored data invalid');
  });

  it('sends Message delivery failed on the first failed Message to the owner', async () => {
    const { watched, posted, flush } = harness();

    watched.error(
      { event: 'message_to_the_owner.delivery_failed', error: describeError(new Error('x')) },
      'The message could not be delivered.',
    );
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Message delivery failed']);
  });

  it('sends Google sign-in unavailable on the third failure within five minutes, not the second', async () => {
    const { watched, posted, advance, flush } = harness();
    const failure = { event: 'auth.google_discovery_failed', error: describeError(new Error('x')) };

    watched.error(failure, 'Google could not be reached.');
    advance(MINUTE);
    watched.error({ ...failure, event: 'auth.google_exchange_failed' }, 'Google could not be reached.');
    await flush();
    expect(posted).toEqual([]);

    advance(MINUTE);
    watched.error(failure, 'Google could not be reached.');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Google sign-in unavailable']);
  });

  it('sends Server errors on the third other error line within five minutes, not the second', async () => {
    const { watched, posted, advance, flush } = harness();

    watched.error({ event: 'brand.new_adapter_failed', error: describeError(new Error('x')) }, 'failed');
    advance(MINUTE);
    watched.error({ event: 'request.failed', error: describeError(new Error('x')) }, 'failed');
    await flush();
    expect(posted).toEqual([]);

    advance(MINUTE);
    watched.error({ event: 'entries.save_failed', error: describeError(new Error('x')) }, 'failed');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Server errors']);
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Count',
      value: '3 in 5 minutes',
      inline: true,
    });
  });

  it('does not count three server errors spread over more than five minutes', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error({ event: 'x.failed' }, 'failed');
      advance(3 * MINUTE);
    }
    await flush();

    expect(posted).toEqual([]);
  });

  it('counts a connection failure without a code as a server error', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error({ event: 'x.failed', error: describeError(new Error('fetch failed')) }, 'failed');
    }
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Server errors']);
  });

  it('keeps each event on its own count and suppression', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 2; index += 1) {
      watched.error({ event: 'x.failed' }, 'failed');
      watched.error({ event: 'auth.google_discovery_failed' }, 'failed');
      watched.error({ event: 'health.probe_unreachable' }, 'failed');
    }
    await flush();
    expect(posted).toEqual([]);

    watched.error({ event: 'x.failed' }, 'failed');
    watched.error({ event: 'message_to_the_owner.delivery_failed' }, 'failed');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual([
      'Server errors',
      'Message delivery failed',
    ]);
  });

  it('does not count a request.failed whose error was already logged, even one with a connection code', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 10; index += 1) {
      watched.error(
        { event: 'request.failed', alreadyLogged: true, error: describeError(new Error('x')) },
        'failed',
      );
      watched.error(
        { event: 'request.failed', alreadyLogged: true, error: connectionError('ECONNRESET') },
        'failed',
      );
    }
    await flush();

    expect(posted).toEqual([]);
  });

  it.each([
    'accounts.collapse_refused',
    'charts.change_refused',
    'operational_events.delivery_failed',
  ])('does not count the line %s', async (event) => {
    const { watched, posted, written, flush } = harness();

    for (let index = 0; index < 10; index += 1) {
      watched.error({ event, error: connectionError('ECONNREFUSED') }, 'failed');
    }
    await flush();

    expect(posted).toEqual([]);
    expect(written).toHaveLength(10);
  });

  it('counts a database connection error as Database unreachable, whatever else the request did', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error({ event: 'entries.find_failed', error: connectionError('ECONNRESET') }, 'failed');
      watched.error({ event: 'request.failed', alreadyLogged: true, error: connectionError('ECONNRESET') }, 'failed');
    }
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Database unreachable']);
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Count',
      value: '3 in 5 minutes',
      inline: true,
    });
  });

  it.each(['request.failed', 'trpc.procedure_failed', 'oauth.token_failed', 'mcp.request_failed'])(
    'counts nothing for a connection a client dropped, as the line %s reports it',
    async (event) => {
      const { watched, posted, written, flush } = harness();

      for (let index = 0; index < 10; index += 1) {
        watched.error({ event, error: connectionError('ECONNRESET') }, 'failed');
      }
      await flush();

      expect(posted).toEqual([]);
      expect(written).toHaveLength(10);
    },
  );

  it('still counts a failure of a request that is not a connection error as Server errors', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error({ event: 'request.failed', error: describeError(new Error('boom')) }, 'failed');
    }
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Server errors']);
  });

  it('names the route template of a failed request and never its real path', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 3; index += 1) {
      watched.error(
        {
          event: 'request.failed',
          routePath: '/entries/[id]',
          path: '/entries/abc?memo=secret',
          error: describeError(new Error('secret memo')),
        },
        'failed',
      );
    }
    await flush();

    const fields = posted[0]?.body.embeds[0]?.fields;
    expect(fields).toContainEqual({ name: 'Route', value: '`/entries/[id]`' });
    const text = JSON.stringify(posted[0]?.body);
    expect(text).not.toContain('secret');
    expect(text).not.toContain('entries/abc');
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
    expect(failure?.message).toBe('An Operational event could not be sent to Discord.');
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

describe('authentication refusals', () => {
  const refusal = { event: 'auth.google_sign_in_refused' };

  it('sends one warning to the events webhook on the twentieth refusal within ten minutes, and nothing on the nineteenth', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 19; index += 1) {
      watched.warn(refusal, 'refused');
      advance(20_000);
    }
    await flush();
    expect(posted).toEqual([]);

    watched.warn(refusal, 'refused');
    await flush();

    expect(posted.map(({ url }) => url)).toEqual([EVENTS_WEBHOOK]);
    expect(posted[0]?.body.embeds[0]).toMatchObject({
      title: 'Authentication refusals',
      color: 0xf1c40f,
    });
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Severity',
      value: 'warning',
      inline: true,
    });
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Count',
      value: '20 in 10 minutes',
      inline: true,
    });
  });

  it('counts the three kinds of refusal together', async () => {
    const { watched, posted, flush } = harness();
    const events = ['auth.google_sign_in_refused', 'mcp.access_token_not_live', 'oauth.token_invalid_grant'];

    for (let index = 0; index < 20; index += 1) {
      watched.warn({ event: events[index % events.length] ?? '' }, 'refused');
    }
    await flush();

    expect(posted).toHaveLength(1);
  });

  it('forgets refusals older than ten minutes', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 19; index += 1) watched.warn(refusal, 'refused');
    advance(10 * MINUTE);
    watched.warn(refusal, 'refused');
    await flush();

    expect(posted).toEqual([]);
  });

  it.each(['auth.google_sign_in_cancelled', 'anything.else'])(
    'does not count the warn line %s',
    async (event) => {
      const { watched, posted, flush } = harness();

      for (let index = 0; index < 30; index += 1) watched.warn({ event }, 'noted');
      await flush();

      expect(posted).toEqual([]);
    },
  );

  it('does not count a refusal written as an error line', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 30; index += 1) watched.error(refusal, 'refused');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Server errors']);
  });

  it('writes a warn line to the inner Logger as it is', () => {
    const { watched, written } = harness();

    watched.warn({ event: 'mcp.access_token_not_live' }, 'not live');

    expect(written).toEqual([{ fields: { event: 'mcp.access_token_not_live' }, message: 'not live' }]);
  });

  it('keeps refusals out of the Alert channel and Alerts out of the events channel', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 20; index += 1) watched.warn(refusal, 'refused');
    watched.error({ event: 'entries.stored_entry_invalid' }, 'broken');
    await flush();

    expect(posted.map(({ url, body }) => [url, body.embeds[0]?.title])).toEqual([
      [EVENTS_WEBHOOK, 'Authentication refusals'],
      [WEBHOOK, 'Stored data invalid'],
    ]);
  });

  it('sends nothing for a severity whose webhook is missing, and still sends the other', async () => {
    const alertsOnly = harness({ only: 'alert' });
    for (let index = 0; index < 20; index += 1) alertsOnly.watched.warn(refusal, 'refused');
    alertsOnly.watched.error({ event: 'entries.stored_entry_invalid' }, 'broken');
    await alertsOnly.flush();
    expect(alertsOnly.posted.map(({ url }) => url)).toEqual([WEBHOOK]);
    expect(alertsOnly.written.map(({ fields }) => fields.event)).not.toContain('operational_events.delivery_failed');

    const eventsOnly = harness({ only: 'events' });
    for (let index = 0; index < 20; index += 1) eventsOnly.watched.warn(refusal, 'refused');
    eventsOnly.watched.error({ event: 'entries.stored_entry_invalid' }, 'broken');
    await eventsOnly.flush();
    expect(eventsOnly.posted.map(({ url }) => url)).toEqual([EVENTS_WEBHOOK]);
    expect(eventsOnly.written.map(({ fields }) => fields.event)).not.toContain('operational_events.delivery_failed');
  });

  it('suppresses a second warning for an hour and reports how many it held back', async () => {
    const { watched, posted, advance, flush } = harness();

    for (let index = 0; index < 25; index += 1) watched.warn(refusal, 'refused');
    await flush();
    advance(61 * MINUTE);
    for (let index = 0; index < 20; index += 1) watched.warn(refusal, 'refused');
    await flush();

    expect(posted).toHaveLength(2);
    expect(posted[1]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Suppressed',
      value: '5',
      inline: true,
    });
  });
});

describe('Google refusing the app credentials', () => {
  const rejected = { event: 'auth.google_client_rejected', error: describeError(new Error('invalid_client')) };

  it('sends Google sign-in unavailable on the first occurrence', async () => {
    const { watched, posted, flush } = harness();

    watched.error(rejected, 'Google refused the credentials.');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Google sign-in unavailable']);
    expect(posted[0]?.body.embeds[0]?.fields).toContainEqual({
      name: 'Log event',
      value: '`auth.google_client_rejected`',
    });
  });

  it('is not counted as an authentication refusal', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 20; index += 1) watched.error(rejected, 'refused');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).toEqual(['Google sign-in unavailable']);
  });

  it('keeps three ordinary Google failures the threshold for the other events', async () => {
    const { watched, posted, flush } = harness();
    const failure = { event: 'auth.google_discovery_failed', error: describeError(new Error('x')) };

    watched.error(failure, 'failed');
    watched.error(failure, 'failed');
    await flush();

    expect(posted).toEqual([]);
  });
});

describe('a Registration', () => {
  const registered = { event: 'auth.user_registered' };

  it('writes an info line to the inner Logger as it is', () => {
    const { watched, written } = harness();

    watched.info(registered, 'A User registered.');

    expect(written).toEqual([{ fields: registered, message: 'A User registered.' }]);
  });

  it('sends one message to the events webhook for each of two in a row', async () => {
    const { watched, posted, flush } = harness();

    watched.info(registered, 'A User registered.');
    watched.info(registered, 'A User registered.');
    await flush();

    expect(posted.map(({ url }) => url)).toEqual([EVENTS_WEBHOOK, EVENTS_WEBHOOK]);
  });

  it('sends both of two Registrations when the clock steps back between them', async () => {
    const { watched, posted, advance, flush } = harness();

    watched.info(registered, 'A User registered.');
    advance(-MINUTE);
    watched.info(registered, 'A User registered.');
    await flush();

    expect(posted).toHaveLength(2);
  });

  it('says that it happened, when and where, and no count, log note or User data', async () => {
    const { watched, posted, flush } = harness();

    watched.info({ ...registered, email: 'ada@example.com' }, 'ada@example.com registered.');
    await flush();

    expect(posted.map(({ body }) => body)).toEqual([
      {
        embeds: [
          {
            title: 'User registered',
            description: 'A new User registered.',
            color: 0x3498db,
            timestamp: '2027-01-15T08:00:00.000Z',
            fields: [
              { name: 'Severity', value: 'info', inline: true },
              { name: 'Environment', value: 'production', inline: true },
              { name: 'Commit', value: '`abcdef0`', inline: true },
              { name: 'Log event', value: '`auth.user_registered`' },
              { name: 'Deployment', value: '[Deployment](https://credebi-abc.vercel.app)' },
            ],
          },
        ],
        allowed_mentions: { parse: [] },
      },
    ]);
  });

  it('sends nothing without the events webhook', async () => {
    const { watched, posted, written, flush } = harness({ only: 'alert' });

    watched.info(registered, 'A User registered.');
    await flush();

    expect(posted).toEqual([]);
    expect(written).toHaveLength(1);
  });

  it('logs a refused delivery and never passes it to the caller', async () => {
    const { watched, written, flush } = harness({
      reply: () => Promise.resolve(new Response(null, { status: 429 })),
    });

    watched.info(registered, 'A User registered.');
    await flush();

    expect(written.map(({ fields }) => fields.event)).toEqual([
      'auth.user_registered',
      'operational_events.delivery_failed',
    ]);
  });

  it.each(['auth.google_sign_in_refused', 'health.probe_unreachable', 'entries.stored_entry_invalid', 'anything.else'])(
    'is the only event an info line can be, so %s on one sends nothing however often',
    async (event) => {
      const { watched, posted, flush } = harness();

      for (let index = 0; index < 30; index += 1) watched.info({ event }, 'noted');
      await flush();

      expect(posted).toEqual([]);
    },
  );

  it('does not count an info line towards Authentication refusals', async () => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 19; index += 1) watched.warn({ event: 'mcp.access_token_not_live' }, 'x');
    watched.info({ event: 'mcp.access_token_not_live' }, 'x');
    await flush();

    expect(posted).toEqual([]);
  });

  it.each(['error', 'warn'] as const)('is not reported by a %s line of the same name', async (level) => {
    const { watched, posted, flush } = harness();

    for (let index = 0; index < 30; index += 1) watched[level](registered, 'noted');
    await flush();

    expect(posted.map(({ body }) => body.embeds[0]?.title)).not.toContain('User registered');
  });
});
