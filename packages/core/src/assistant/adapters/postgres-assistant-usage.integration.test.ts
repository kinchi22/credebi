import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isErr, ok, type UserId } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { createPostgresAssistantUsage } from './postgres-assistant-usage';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const UNREACHABLE_URL = 'postgresql://absent:absent@127.0.0.1:1/absent';

const logged: LogFields[] = [];
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
  },
  warn: (fields) => {
    logged.push(fields);
  },
  info: (fields) => {
    logged.push(fields);
  },
};

const usage = createPostgresAssistantUsage(databaseUrl, logger);
const dead = createPostgresAssistantUsage(UNREACHABLE_URL, logger);
const { database, close } = createDatabase(databaseUrl);

afterAll(async () => {
  await Promise.all([usage.close(), dead.close(), close()]);
});

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const NOW = new Date('2026-03-10T12:00:00.000Z');
const SINCE = new Date('2026-03-09T12:00:00.000Z');
const LIMIT = 50;

const counting = (userId: UserId) => usage.countMessage(userId, { sentAt: NOW, since: SINCE, limit: LIMIT });

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [GRACE, 'grace@example.com'],
  ]) {
    await database.execute(sql`insert into users (id, email, created_at) values (${id}, ${email}, now())`);
    await database.execute(sql`insert into assistant_access (user_id) values (${id})`);
  }
  logged.length = 0;
});

const sent = (userId: UserId, at: Date, count = 1) =>
  database.execute(
    sql`insert into assistant_messages (user_id, sent_at) select ${userId}, ${at.toISOString()}::timestamptz from generate_series(1, ${count})`,
  );

const timesOf = async (userId: UserId): Promise<readonly string[]> => {
  const { rows } = await database.execute(
    sql`select sent_at from assistant_messages where user_id = ${userId} order by sent_at`,
  );
  return rows.map((row) => new Date(String(row['sent_at'])).toISOString());
};

describe('createPostgresAssistantUsage', () => {
  it('records the time of a counted message', async () => {
    expect(await counting(ADA)).toEqual(ok({ kind: 'counted' }));

    expect(await timesOf(ADA)).toEqual([NOW.toISOString()]);
  });

  it('lets no more than the limit pass when messages are sent in parallel', async () => {
    await sent(ADA, new Date('2026-03-10T11:00:00.000Z'), 45);

    const answers = await Promise.all(Array.from({ length: 20 }, () => counting(ADA)));

    const kinds = answers.map((answer) => (answer.ok ? answer.value.kind : 'failed'));
    expect(kinds.filter((kind) => kind === 'counted')).toHaveLength(5);
    expect(kinds.filter((kind) => kind === 'full')).toHaveLength(15);
    expect(await timesOf(ADA)).toHaveLength(LIMIT);
  });

  it('names the message that has to leave the window before another is counted', async () => {
    await sent(ADA, new Date('2026-03-09T13:00:00.000Z'));
    await sent(ADA, new Date('2026-03-09T14:00:00.000Z'));
    await sent(ADA, new Date('2026-03-10T11:00:00.000Z'), 49);

    expect(await counting(ADA)).toEqual(
      ok({ kind: 'full', blockingSentAt: new Date('2026-03-09T14:00:00.000Z') }),
    );
  });

  it('deletes the records of 24 hours ago and older, of that User alone', async () => {
    const recent = new Date('2026-03-09T12:00:00.001Z');
    await sent(ADA, SINCE);
    await sent(ADA, recent);
    await sent(GRACE, SINCE);

    await counting(ADA);

    expect(await timesOf(ADA)).toEqual([recent.toISOString(), NOW.toISOString()]);
    expect(await timesOf(GRACE)).toEqual([SINCE.toISOString()]);
  });

  it('counts each User apart', async () => {
    await sent(GRACE, NOW, LIMIT);

    expect(await counting(ADA)).toEqual(ok({ kind: 'counted' }));
  });

  it('counts nothing for a User without access', async () => {
    await database.execute(sql`delete from assistant_access where user_id = ${ADA}`);

    expect(await counting(ADA)).toEqual(ok({ kind: 'no_access' }));
    expect(await timesOf(ADA)).toEqual([]);
  });

  it('answers that the database is unavailable and logs it when a message cannot be counted', async () => {
    const result = await dead.countMessage(ADA, { sentAt: NOW, since: SINCE, limit: LIMIT });

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged).toEqual([expect.objectContaining({ event: 'assistant.message_count_failed' })]);
  });
});
