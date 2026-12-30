import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isErr, ok, type UserId } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { createPostgresUserRepository } from '../../auth/adapters/postgres-user-repository';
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
const users = createPostgresUserRepository(databaseUrl, logger);
const { database, close } = createDatabase(databaseUrl);
const other = createDatabase(databaseUrl);

afterAll(async () => {
  await Promise.all([usage.close(), dead.close(), users.close(), close(), other.close()]);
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

const WAITS_AT_MOST = 200;

async function waitingForALock(count: number): Promise<void> {
  for (let attempt = 0; attempt < WAITS_AT_MOST; attempt += 1) {
    const { rows } = await database.execute(
      sql`select count(*)::int as waiting from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (Number(rows[0]?.['waiting']) >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Fewer than ${String(count)} statements came to wait for a lock.`);
}

async function holding(statement: ReturnType<typeof sql>): Promise<() => Promise<void>> {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let locked: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    locked = resolve;
  });
  const transaction = other.database.transaction(async (open) => {
    await open.execute(statement);
    locked();
    await released;
  });
  await held;
  return async () => {
    release();
    await transaction;
  };
}

const OLD = new Date('2026-03-01T00:00:00.000Z');

const holdingARecord = async () => {
  await sent(ADA, OLD);
  return holding(sql`select 1 from assistant_messages where user_id = ${ADA} for update`);
};

const revoke = (userId: UserId) => database.execute(sql`delete from assistant_access where user_id = ${userId}`);

const grantAgain = (userId: UserId) =>
  database.execute(sql`insert into assistant_access (user_id) values (${userId}) on conflict do nothing`);

describe('counting a message beside other writes', () => {
  it('lets the User be deleted while their message is being counted', async () => {
    const release = await holdingARecord();
    const counted = counting(ADA);
    await waitingForALock(1);
    const removed = users.remove(ADA);
    await waitingForALock(2);

    await release();

    expect(await counted).toEqual(ok({ kind: 'counted' }));
    expect(await removed).toEqual(ok(undefined));
    expect(await timesOf(ADA)).toEqual([]);
  });

  it('counts nothing for a User being deleted', async () => {
    const release = await holding(sql`select 1 from assistant_access where user_id = ${ADA} for update`);
    const removed = users.remove(ADA);
    await waitingForALock(1);
    const counted = counting(ADA);
    await waitingForALock(2);

    await release();

    expect(await removed).toEqual(ok(undefined));
    expect(await counted).toEqual(ok({ kind: 'no_access' }));
  });

  it('lets access be revoked, granted again and granted to another while a message is being counted', async () => {
    await revoke(GRACE);
    const release = await holdingARecord();
    const counted = counting(ADA);
    await waitingForALock(1);
    await grantAgain(GRACE);
    const revoked = revoke(ADA).then(() => grantAgain(ADA));
    await waitingForALock(2);

    await release();

    expect(await counted).toEqual(ok({ kind: 'counted' }));
    await revoked;
    expect(await counting(ADA)).toEqual(ok({ kind: 'counted' }));
    expect(await counting(GRACE)).toEqual(ok({ kind: 'counted' }));
  });

  it('counts nothing for a User whose access is being revoked', async () => {
    const release = await holding(sql`delete from assistant_access where user_id = ${ADA}`);
    const counted = counting(ADA);
    await waitingForALock(1);

    await release();

    expect(await counted).toEqual(ok({ kind: 'no_access' }));
  });
});
