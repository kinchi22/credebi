import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { takeRecord, type Query } from './books-records.ts';
import { IMAGE, migrateFolder, psql } from './integration/postgres-container.ts';

const DB_PACKAGE = path.resolve(import.meta.dirname, '..', 'packages', 'db');

const ADA = '01920000-0000-7000-8000-0000000000a1';
const CASH = '01920000-0000-7000-8000-00000000c001';
const ENTRY = '01920000-0000-7000-8000-0000000e0001';
const MULTI_BYTE = String.fromCodePoint(0xb354, 0xce58, 0xd398, 0xc774, 0x3068, 0x91ce, 0x83dc);
const HUGE = '9007199254740993';

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-records-test-'));
let container: StartedPostgreSqlContainer | undefined;

const started = (): StartedPostgreSqlContainer => {
  if (container === undefined) throw new Error('The Postgres container did not start.');
  return container;
};

const query: Query = async (sql) => {
  const result = await psql(started(), '-c', sql);
  if (result.exitCode !== 0) throw new Error(result.output);
  return result.output.trim();
};

beforeAll(async () => {
  container = await new PostgreSqlContainer(IMAGE).start();
  expect(migrateFolder(container.getConnectionUri(), path.join(DB_PACKAGE, 'drizzle'), scratch).status).toBe(0);
  const written = await psql(
    container,
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    `insert into users (id, email, created_at) values ('${ADA}', 'ada@example.com', now());
     insert into accounts (id, user_id, account_type, name, position, active_from) values
       ('${CASH}', '${ADA}', 'asset', 'Cash', 0, '2026-01-01');
     insert into entries (id, entry_date, memo, created_at, user_id) values
       ('${ENTRY}', '2026-09-15', 'Seed', now(), '${ADA}');
     insert into entry_lines (entry_id, line_number, account_id, side, amount, user_id) values
       ('${ENTRY}', 1, '${CASH}', 'debit', ${HUGE}, '${ADA}'),
       ('${ENTRY}', 2, '${CASH}', 'credit', 5, '${ADA}');`,
  );
  expect(written.exitCode, written.output).toBe(0);
});

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  await container?.stop();
});

describe('takeRecord', () => {
  it('records the row count and the primary key of every table of the books', async () => {
    const record = await takeRecord(query);

    expect(record['entry_lines']?.count).toBe(2);
    expect(record['entry_lines']?.primaryKey).toEqual(['entry_id', 'line_number']);
    expect(record['users']?.primaryKey).toEqual(['id']);
    expect(record['users']?.count).toBe(1);
  });

  it('records a table that holds no rows with a count of zero', async () => {
    const record = await takeRecord(query);

    expect(record['connections']).toEqual({ primaryKey: ['id'], count: 0, rows: [] });
  });

  it('records every value of a row, a bigint exactly', async () => {
    const record = await takeRecord(query);

    const lines = record['entry_lines']?.rows ?? [];
    const first = lines.find((row) => row['line_number'] === '1');
    expect(first).toMatchObject({ entry_id: ENTRY, account_id: CASH, side: 'debit', amount: HUGE, user_id: ADA });
    expect(lines).toHaveLength(2);
  });

  it('records multi-byte text intact however many rows carry it', async () => {
    const written = await psql(
      started(),
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `insert into entries (id, entry_date, memo, created_at, user_id)
       select gen_random_uuid(), '2026-09-16', '${MULTI_BYTE} ' || n, now(), '${ADA}'
       from generate_series(1, 3000) n`,
    );
    expect(written.exitCode, written.output).toBe(0);

    const record = await takeRecord(query);

    const memos = (record['entries']?.rows ?? []).map((row) => row['memo']);
    expect(memos).toHaveLength(3001);
    expect(memos).toContain(`${MULTI_BYTE} 2999`);
    expect(memos.filter((memo) => typeof memo === 'string' && memo.includes('\uFFFD'))).toEqual([]);
  });

  it('records no table of the migration journal', async () => {
    const record = await takeRecord(query);

    expect(Object.keys(record)).not.toContain('__drizzle_migrations');
  });

  it('fails when a query fails', async () => {
    const failing: Query = () => Promise.reject(new Error('connection refused'));

    await expect(takeRecord(failing)).rejects.toThrow('connection refused');
  });

  it('fails when a query answers something that is not a record', async () => {
    const wrong: Query = () => Promise.resolve('not json');

    await expect(takeRecord(wrong)).rejects.toThrow();
  });
});
