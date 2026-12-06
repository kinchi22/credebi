import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IMAGE, runMigrations } from './integration/postgres-container.ts';
import { journalUpTo } from './upgrade-report.ts';

const DB_PACKAGE = path.resolve(import.meta.dirname, '..', 'packages', 'db');
const BEFORE_BACKFILL = '0015_entries_entered_at';

const ADA = '01920000-0000-7000-8000-0000000000a1';
const GRACE = '01920000-0000-7000-8000-0000000000a2';
const ADAS_CASH = '01920000-0000-7000-8000-00000000c001';
const GRACES_CASH = '01920000-0000-7000-8000-00000000d001';
const ADAS_ENTRY = '01920000-0000-7000-8000-0000000e0001';
const GRACES_ENTRY = '01920000-0000-7000-8000-0000000e0002';

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-backfill-test-'));
let container: StartedPostgreSqlContainer | undefined;

beforeAll(async () => {
  container = await new PostgreSqlContainer(IMAGE).start();
});

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  await container?.stop();
});

function migrate(url: string, out: string): number {
  const config = path.join(scratch, 'drizzle.config.mjs');
  writeFileSync(
    config,
    `export default { dialect: 'postgresql', out: ${JSON.stringify(out)}, dbCredentials: { url: process.env.DATABASE_URL } };\n`,
  );
  return runMigrations(url, DB_PACKAGE, config).status;
}

function drizzleFolderUpTo(tag: string): string {
  const folder = path.join(scratch, 'earlier');
  cpSync(path.join(DB_PACKAGE, 'drizzle'), folder, { recursive: true });
  const journalFile = path.join(folder, 'meta', '_journal.json');
  writeFileSync(journalFile, journalUpTo(readFileSync(journalFile, 'utf8'), tag));
  return folder;
}

async function psql(started: StartedPostgreSqlContainer, statement: string): Promise<string> {
  const result = await started.exec([
    'psql',
    '-U',
    started.getUsername(),
    '-d',
    started.getDatabase(),
    '-At',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    statement,
  ]);
  expect(result.exitCode, result.output).toBe(0);
  return result.output.trim();
}

describe('the Entry line User backfill', () => {
  it('gives every Entry line written before it the User of its Entry', async () => {
    const started = container;
    if (started === undefined) {
      throw new Error('The Postgres container did not start.');
    }
    const url = started.getConnectionUri();
    expect(migrate(url, drizzleFolderUpTo(BEFORE_BACKFILL))).toBe(0);

    await psql(
      started,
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

    expect(migrate(url, path.join(DB_PACKAGE, 'drizzle'))).toBe(0);

    expect(
      await psql(started, 'select entry_id, user_id from entry_lines order by entry_id'),
    ).toBe(`${ADAS_ENTRY}|${ADA}\n${GRACES_ENTRY}|${GRACE}`);
  }, 180_000);
});
