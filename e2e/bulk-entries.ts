import { createHash, randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { createDatabase } from '@repo/db';
import { SESSION_COOKIE } from './session';

const ENTRY_DAY = '2026-01-01';

const AMOUNT = 1200;

const MS_PER_DAY = 86_400_000;

export const bulkMemo = (index: number): string => `Bulk ${String(index).padStart(3, '0')}`;

function uuidV7(milliseconds: number): string {
  const time = milliseconds.toString(16).padStart(12, '0');
  const random = randomBytes(10).toString('hex');
  const variant = ((Number.parseInt(random.slice(3, 4), 16) & 0x3) | 0x8).toString(16);
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-${variant}${random.slice(4, 7)}-${random.slice(8, 20)}`;
}

export async function insertBulkEntries(page: Page, count: number): Promise<void> {
  const url = process.env['DATABASE_URL'] ?? '';
  expect(url, 'inserting Entries needs the DATABASE_URL the app runs against').not.toBe('');
  const session = (await page.context().cookies()).find(({ name }) => name === SESSION_COOKIE);
  expect(session, 'inserting Entries needs a signed-in User').toBeDefined();
  const tokenHash = createHash('sha256')
    .update(session?.value ?? '')
    .digest('hex');
  const start = Date.now() - MS_PER_DAY;
  const ids = Array.from({ length: count }, (_, index) => `'${uuidV7(start + index * 1000)}'`).join(', ');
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
        SELECT series.id::uuid,
               '${ENTRY_DAY}'::date,
               'Bulk ' || lpad((series.position - 1)::text, 3, '0'),
               '',
               now() - interval '1 day' + (series.position - 1) * interval '1 second',
               now() - interval '1 day' + (series.position - 1) * interval '1 second',
               owner.id
        FROM unnest(ARRAY[${ids}]) WITH ORDINALITY AS series(id, position), owner
        RETURNING id
      )
      INSERT INTO entry_lines (entry_id, line_number, account_id, side, amount)
      SELECT posted.id,
             lines.line_number,
             CASE lines.side WHEN 'debit' THEN (SELECT id FROM debit) ELSE (SELECT id FROM credit) END,
             lines.side,
             ${String(AMOUNT)}
      FROM posted, (VALUES (1, 'debit'), (2, 'credit')) AS lines(line_number, side)
    `);
    expect(result.rowCount, `${String(count)} balanced two-line Entries were inserted`).toBe(count * 2);
  } finally {
    await close();
  }
}
