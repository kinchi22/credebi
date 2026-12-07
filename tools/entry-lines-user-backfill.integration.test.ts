import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cutMigrations,
  IMAGE,
  migrateFolder,
  psql,
} from './integration/postgres-container.ts';

const DB_PACKAGE = path.resolve(import.meta.dirname, '..', 'packages', 'db');
const CUTS = ['0015_entries_entered_at', '0016_cross_user_composite_foreign_keys'] as const;

const ADA = '01920000-0000-7000-8000-0000000000a1';
const GRACE = '01920000-0000-7000-8000-0000000000a2';
const ADAS_CASH = '01920000-0000-7000-8000-00000000c001';
const GRACES_CASH = '01920000-0000-7000-8000-00000000d001';
const ADAS_ENTRY = '01920000-0000-7000-8000-0000000e0001';
const GRACES_ENTRY = '01920000-0000-7000-8000-0000000e0002';

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-backfill-test-'));
let container: StartedPostgreSqlContainer | undefined;

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe.each(CUTS)('the Entry line User backfill from %s', (cut) => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer(IMAGE).start();
  });

  afterAll(async () => {
    await container?.stop();
  });

  it('gives every Entry line written before it the User of its Entry', async () => {
    const started = container;
    if (started === undefined) {
      throw new Error('The Postgres container did not start.');
    }
    const url = started.getConnectionUri();
    const earlier = cutMigrations(
      path.join(DB_PACKAGE, 'drizzle'),
      cut,
      path.join(scratch, 'earlier'),
    );
    expect(migrateFolder(url, earlier, scratch).status).toBe(0);

    const written = await psql(
      started,
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `insert into users (id, email, created_at) values
         ('${ADA}', 'ada@example.com', now()), ('${GRACE}', 'grace@example.com', now());
       insert into accounts (id, user_id, account_type, name, position, active_from) values
         ('${ADAS_CASH}', '${ADA}', 'asset', 'Cash', 0, '2026-01-01'),
         ('${GRACES_CASH}', '${GRACE}', 'asset', 'Cash', 0, '2026-01-01');
       insert into entries (id, entry_date, memo, created_at, user_id) values
         ('${ADAS_ENTRY}', '2026-09-15', 'Seed', now(), '${ADA}'),
         ('${GRACES_ENTRY}', '2026-09-15', 'Seed', now(), '${GRACE}');
       insert into entry_lines (entry_id, line_number, account_id, side, amount) values
         ('${ADAS_ENTRY}', 1, '${ADAS_CASH}', 'debit', 100),
         ('${GRACES_ENTRY}', 1, '${GRACES_CASH}', 'debit', 100);`,
    );
    expect(written.exitCode, written.output).toBe(0);

    expect(migrateFolder(url, path.join(DB_PACKAGE, 'drizzle'), scratch).status).toBe(0);

    const read = await psql(
      started,
      '-c',
      'select entry_id, user_id from entry_lines order by entry_id',
    );
    expect(read.output.trim()).toBe(`${ADAS_ENTRY}|${ADA}\n${GRACES_ENTRY}|${GRACE}`);
  }, 180_000);
});
