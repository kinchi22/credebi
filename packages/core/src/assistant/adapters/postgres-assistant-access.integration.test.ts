import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isErr, ok, type UserId } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { createPostgresAssistantAccess } from './postgres-assistant-access';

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

const access = createPostgresAssistantAccess(databaseUrl, logger);
const dead = createPostgresAssistantAccess(UNREACHABLE_URL, logger);
const { database, close } = createDatabase(databaseUrl);

afterAll(async () => {
  await Promise.all([access.close(), dead.close(), close()]);
});

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [GRACE, 'grace@example.com'],
  ]) {
    await database.execute(
      sql`insert into users (id, email, created_at) values (${id}, ${email}, now())`,
    );
  }
  logged.length = 0;
});

const grant = (userId: UserId) =>
  database.execute(sql`insert into assistant_access (user_id) values (${userId})`);

describe('createPostgresAssistantAccess', () => {
  it('grants nobody who has no row', async () => {
    expect(await access.isGranted(ADA)).toEqual(ok(false));
  });

  it('grants the User a row names, and no other User', async () => {
    await grant(ADA);

    expect(await access.isGranted(ADA)).toEqual(ok(true));
    expect(await access.isGranted(GRACE)).toEqual(ok(false));
  });

  it('takes a deleted row into account on the next read', async () => {
    await grant(ADA);
    expect(await access.isGranted(ADA)).toEqual(ok(true));

    await database.execute(sql`delete from assistant_access where user_id = ${ADA}`);

    expect(await access.isGranted(ADA)).toEqual(ok(false));
  });

  it('answers that the database is unavailable and logs it when access cannot be read', async () => {
    const result = await dead.isGranted(ADA);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged).toEqual([expect.objectContaining({ event: 'assistant.access_read_failed' })]);
  });
});
