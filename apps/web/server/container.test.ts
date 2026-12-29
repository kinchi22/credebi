import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContainer } from './container';
import { parseEnv } from './env';

vi.mock('server-only', () => ({}));

const scheduled = vi.hoisted(() => ({ tasks: [] as (() => Promise<void>)[] }));

vi.mock('next/server', () => ({
  after: (task: () => Promise<void>) => {
    scheduled.tasks.push(task);
  },
}));

const UNREACHABLE = 'postgres://app:app@127.0.0.1:1/ledger';

function containerWith(alertsWebhook: string | undefined) {
  return createContainer(
    parseEnv({
      DATABASE_URL: UNREACHABLE,
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
      VERCEL_ENV: alertsWebhook === undefined ? 'preview' : 'production',
      RESEND_API_KEY: 'key',
      CONTACT_EMAIL: 'owner@example.com',
      CONTACT_FROM_EMAIL: 'noreply@example.com',
      ...(alertsWebhook === undefined ? {} : { DISCORD_ALERTS_WEBHOOK_URL: alertsWebhook }),
    }),
  );
}

afterEach(() => {
  scheduled.tasks.length = 0;
  delete (globalThis as { __credebiOperationalTally?: unknown }).__credebiOperationalTally;
});

describe('createContainer and refusals', () => {
  it('schedules a warning after the response on the twentieth refusal with only the events webhook set', () => {
    const container = createContainer(
      parseEnv({
        DATABASE_URL: UNREACHABLE,
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
        VERCEL_ENV: 'production',
        RESEND_API_KEY: 'key',
        CONTACT_EMAIL: 'owner@example.com',
        CONTACT_FROM_EMAIL: 'noreply@example.com',
        DISCORD_EVENTS_WEBHOOK_URL: 'https://discord.com/api/webhooks/2/events',
      }),
    );

    for (let index = 0; index < 19; index += 1) container.logger.warn({ event: 'mcp.access_token_not_live' }, 'x');
    expect(scheduled.tasks).toHaveLength(0);
    container.logger.warn({ event: 'mcp.access_token_not_live' }, 'x');

    expect(scheduled.tasks).toHaveLength(1);
  });
});

describe('createContainer and a Registration', () => {
  it('schedules one send after the response on Production with only the events webhook set', () => {
    const container = createContainer(
      parseEnv({
        DATABASE_URL: UNREACHABLE,
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
        VERCEL_ENV: 'production',
        RESEND_API_KEY: 'key',
        CONTACT_EMAIL: 'owner@example.com',
        CONTACT_FROM_EMAIL: 'noreply@example.com',
        DISCORD_EVENTS_WEBHOOK_URL: 'https://discord.com/api/webhooks/2/events',
      }),
    );

    container.logger.info({ event: 'auth.user_registered' }, 'A User registered.');

    expect(scheduled.tasks).toHaveLength(1);
  });
});

describe('createContainer', () => {
  it('schedules an Alert after the response when the database stays unreachable on Production', async () => {
    const { getHealth } = containerWith('https://discord.com/api/webhooks/1/token');

    await getHealth();
    await getHealth();
    expect(scheduled.tasks).toHaveLength(0);
    await getHealth();

    expect(scheduled.tasks).toHaveLength(1);
  });

  it('schedules nothing outside Production, however often the database is unreachable', async () => {
    const { getHealth } = containerWith(undefined);

    for (let index = 0; index < 5; index += 1) await getHealth();

    expect(scheduled.tasks).toHaveLength(0);
  });
});
