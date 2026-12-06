import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runMigrations } from './integration/postgres-container.ts';
import { journalUpTo } from './upgrade-report.ts';

const DB_PACKAGE = path.resolve(import.meta.dirname, '..', 'packages', 'db');

type Client = {
  connect(): Promise<void>;
  query(text: string, values?: readonly string[]): Promise<{ rows: unknown[] }>;
  end(): Promise<void>;
};
const { Client } = createRequire(path.join(DB_PACKAGE, 'package.json'))('pg') as {
  Client: new (options: { connectionString: string }) => Client;
};
const BEFORE_BACKFILL = '0015_entries_entered_at';
const PROBE_DATABASE = 'entry_lines_user_backfill';

const configuredUrl = process.env['TEST_DATABASE_URL'];
if (configuredUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}
const adminUrl: string = configuredUrl;
const probeUrl = (() => {
  const url = new URL(adminUrl);
  url.pathname = `/${PROBE_DATABASE}`;
  return url.toString();
})();

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-backfill-test-'));

async function recreateProbeDatabase(create: boolean): Promise<void> {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${PROBE_DATABASE}`);
  if (create) {
    await admin.query(`create database ${PROBE_DATABASE}`);
  }
  await admin.end();
}

function migrate(out: string): number {
  const config = path.join(scratch, 'drizzle.config.mjs');
  writeFileSync(
    config,
    `export default { dialect: 'postgresql', out: ${JSON.stringify(out)}, dbCredentials: { url: process.env.DATABASE_URL } };\n`,
  );
  return runMigrations(probeUrl, DB_PACKAGE, config).status;
}

function drizzleFolderUpTo(tag: string): string {
  const folder = path.join(scratch, 'earlier');
  cpSync(path.join(DB_PACKAGE, 'drizzle'), folder, { recursive: true });
  const journalFile = path.join(folder, 'meta', '_journal.json');
  writeFileSync(journalFile, journalUpTo(readFileSync(journalFile, 'utf8'), tag));
  return folder;
}

afterAll(async () => {
  rmSync(scratch, { recursive: true, force: true });
  await recreateProbeDatabase(false);
});

const ADA = '01920000-0000-7000-8000-0000000000a1';
const GRACE = '01920000-0000-7000-8000-0000000000a2';
const ADAS_CASH = '01920000-0000-7000-8000-00000000c001';
const GRACES_CASH = '01920000-0000-7000-8000-00000000d001';
const ADAS_ENTRY = '01920000-0000-7000-8000-0000000e0001';
const GRACES_ENTRY = '01920000-0000-7000-8000-0000000e0002';

describe('the Entry line User backfill', () => {
  it('gives every Entry line written before it the User of its Entry', async () => {
    await recreateProbeDatabase(true);
    expect(migrate(drizzleFolderUpTo(BEFORE_BACKFILL))).toBe(0);

    const probe = new Client({ connectionString: probeUrl });
    await probe.connect();
    for (const [id, email] of [
      [ADA, 'ada@example.com'],
      [GRACE, 'grace@example.com'],
    ] as const) {
      await probe.query('insert into users (id, email, created_at) values ($1, $2, now())', [
        id,
        email,
      ]);
    }
    for (const [entry, user, account] of [
      [ADAS_ENTRY, ADA, ADAS_CASH],
      [GRACES_ENTRY, GRACE, GRACES_CASH],
    ] as const) {
      await probe.query(
        `insert into accounts (id, user_id, account_type, name, position, active_from)
         values ($1, $2, 'asset', 'Cash', 0, '2026-01-01')`,
        [account, user],
      );
      await probe.query(
        `insert into entries (id, entry_date, memo, created_at, user_id)
         values ($1, '2026-09-15', 'Seed', now(), $2)`,
        [entry, user],
      );
      await probe.query(
        `insert into entry_lines (entry_id, line_number, account_id, side, amount)
         values ($1, 1, $2, 'debit', 100)`,
        [entry, account],
      );
    }

    expect(migrate(path.join(DB_PACKAGE, 'drizzle'))).toBe(0);

    const lines = await probe.query('select entry_id, user_id from entry_lines order by entry_id');
    await probe.end();
    expect(lines.rows).toEqual([
      { entry_id: ADAS_ENTRY, user_id: ADA },
      { entry_id: GRACES_ENTRY, user_id: GRACE },
    ]);
  }, 120_000);
});
