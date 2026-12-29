import { sql } from 'drizzle-orm';
import type { Pool, PoolClient } from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from './client';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const administrator = createDatabase(databaseUrl);

const uncaught: unknown[] = [];
const recordUncaught = (error: unknown) => {
  uncaught.push(error);
};

let subject: ReturnType<typeof createDatabase>;
let connectionClosed: Promise<void>;

beforeEach(() => {
  uncaught.length = 0;
  process.on('uncaughtException', recordUncaught);
  subject = createDatabase(databaseUrl);
  const { $client: pool } = subject.database as Database & { $client: Pool };
  connectionClosed = new Promise((resolve) => {
    pool.once('connect', (client: PoolClient) => {
      client.once('end', resolve);
    });
  });
});

afterEach(async () => {
  process.off('uncaughtException', recordUncaught);
  await subject.close();
});

afterAll(async () => {
  await administrator.close();
});

type Querier = Pick<Database, 'execute'>;

const backendOf = async (querier: Querier): Promise<number> => {
  const { rows } = await querier.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
  return Number(rows[0]?.pid);
};

const terminate = async (backend: number): Promise<void> => {
  await administrator.database.execute(sql`select pg_terminate_backend(${backend}::int, 5000)`);
  await connectionClosed;
};

describe('createDatabase when the database ends a connection', () => {
  it('handles the drop of an idle connection and serves the next query on a new one', async () => {
    const dropped = await backendOf(subject.database);

    await terminate(dropped);

    expect(uncaught).toEqual([]);
    expect(await backendOf(subject.database)).not.toBe(dropped);
  });

  it('rejects a transaction dropped between queries and serves the next query on a new connection', async () => {
    let dropped = 0;

    const transaction = subject.database.transaction(async (tx) => {
      dropped = await backendOf(tx);
      await terminate(dropped);
      await backendOf(tx);
    });

    await expect(transaction).rejects.toThrow(Error);
    expect(uncaught).toEqual([]);
    expect(await backendOf(subject.database)).not.toBe(dropped);
  });

  it('rejects a transaction dropped during a query and serves the next query on a new connection', async () => {
    let dropped = 0;

    const transaction = subject.database.transaction(async (tx) => {
      dropped = await backendOf(tx);
      await tx.execute(sql`select pg_terminate_backend(pg_backend_pid())`);
    });

    await expect(transaction).rejects.toThrow(Error);
    await connectionClosed;
    expect(uncaught).toEqual([]);
    expect(await backendOf(subject.database)).not.toBe(dropped);
  });
});
