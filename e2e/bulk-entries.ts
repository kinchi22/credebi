import { createHash } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { createDatabase } from '@repo/db';
import { uuidV7Like } from './mcp';
import { SESSION_COOKIE } from './session';

const ENTRY_DAY = '2026-01-01';

const AMOUNT = 1200;

const MS_PER_DAY = 86_400_000;

export const bulkMemo = (index: number): string => `Bulk ${String(index).padStart(3, '0')}`;

export async function insertBulkEntries(page: Page, count: number): Promise<void> {
  const url = process.env['DATABASE_URL'] ?? '';
  expect(url, 'inserting Entries needs the DATABASE_URL the app runs against').not.toBe('');
  const session = (await page.context().cookies()).find(({ name }) => name === SESSION_COOKIE);
  expect(session, 'inserting Entries needs a signed-in User').toBeDefined();
  const tokenHash = createHash('sha256')
    .update(session?.value ?? '')
    .digest('hex');
  const start = Date.now() - MS_PER_DAY;
  const quoted = (value: (index: number) => string): string =>
    Array.from({ length: count }, (_, index) => `'${value(index)}'`).join(', ');
  const ids = quoted(() => uuidV7Like());
  const memos = quoted(bulkMemo);
  const enteredAts = quoted((index) => new Date(start + index * 1000).toISOString());
  const { database, close } = createDatabase(url);
  try {
    const result = await database.execute(`
      WITH owner AS (
        SELECT user_id AS id FROM sessions WHERE token_hash = '${tokenHash}'
      ),
      debit AS (
        SELECT accounts.id FROM accounts, owner
        WHERE accounts.user_id = owner.id AND accounts.name = 'Food' AND accounts.removed_at IS NULL
      ),
      credit AS (
        SELECT accounts.id FROM accounts, owner
        WHERE accounts.user_id = owner.id AND accounts.name = 'Cash' AND accounts.removed_at IS NULL
      ),
      posted AS (
        INSERT INTO entries (id, entry_date, memo, title, created_at, entered_at, user_id)
        SELECT series.id::uuid, '${ENTRY_DAY}'::date, series.memo, '',
               series.entered_at::timestamptz, series.entered_at::timestamptz, owner.id
        FROM unnest(ARRAY[${ids}], ARRAY[${memos}], ARRAY[${enteredAts}]) AS series(id, memo, entered_at), owner
        RETURNING id
      )
      INSERT INTO entry_lines (entry_id, line_number, account_id, user_id, side, amount)
      SELECT posted.id,
             lines.line_number,
             CASE lines.side WHEN 'debit' THEN (SELECT id FROM debit) ELSE (SELECT id FROM credit) END,
             (SELECT id FROM owner),
             lines.side,
             ${String(AMOUNT)}
      FROM posted, (VALUES (1, 'debit'), (2, 'credit')) AS lines(line_number, side)
    `);
    expect(result.rowCount, `${String(count)} balanced two-line Entries were inserted`).toBe(count * 2);
  } finally {
    await close();
  }
}
