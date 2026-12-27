import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { fixToday } from './date-presets';
import {
  changeEntryDay,
  deleteListed,
  entryForm,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  saveEdit,
  submit,
  titled,
  titleField,
} from './entries';
import { uniqueTitle } from './entry-templates';
import { expectFormTakesInput } from './loading-indicator';
import { accountIds, connectBooks, postEntry, twoLines } from './mcp';
import { test as withClient } from './oauth';
import {
  expectDueCount,
  expectListedRowDay,
  fillFromRecurring,
  monthly,
  recurring,
  saveRecurring,
  startOn,
  TODAY,
  typeByHand,
  yearly,
  type Rule,
} from './recurring-entries';
import { idNamed } from './seeding';

async function startWithNovemberMissed(page: Page): Promise<string> {
  const title = uniqueTitle('Rent');
  await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-11-05'));
  await page.goto('/entries');
  await expectFormTakesInput(entryForm(page));
  await expectListedRowDay(page, title, 'Nov 5');
  return title;
}

async function enter(page: Page, title: string, day: string, memo = memoOf('Entered')): Promise<string> {
  await postEntries(page, [titled(title, memo, day)]);
  await page.goto('/entries');
  return memo;
}

test('moves to December, without a reload, once the missed November is added from the list', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);

  await fillFromRecurring(page, title);
  await submit(entryForm(page));

  await expect(listedEntry(page, `memo of ${title}`)).toHaveCount(1);
  await expectListedRowDay(page, title, 'Dec 5');
  await expectDueCount(page, 1);
});

test('counts an Entry typed by hand, in another case and with another amount and Accounts', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);

  await typeByHand(page, '2026-11-20', `  ${title.toUpperCase()} `);

  await expectListedRowDay(page, title, 'Dec 5');
});

withClient('counts an Entry posted through MCP', async ({ page, request, client }) => {
  withClient.slow();
  const title = uniqueTitle('Rent');
  await fixToday(page, TODAY);
  const { token } = await connectBooks(page, request, client);
  await openEntryForm(page, 'Two-line mode');
  await saveRecurring(page, recurring(title), monthly('2026-11-05'));
  const ids = await accountIds(request, token);

  await postEntry(request, token, {
    entryDate: '2026-11-07',
    title,
    memo: `posted by a client ${randomUUID()}`,
    lines: twoLines(idNamed(ids, 'Food', 'account'), idNamed(ids, 'Cash', 'account'), 999),
  });
  await page.goto('/entries');

  await expectListedRowDay(page, title, 'Dec 5');
});

test('counts no Entry with another Title', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);

  await enter(page, `${title} more`, '2026-11-05');

  await expectListedRowDay(page, title, 'Nov 5');
});

for (const [name, day, next] of [
  ['November entered in December', '2026-11-30', 'Dec 5'],
  ['December entered alone, dropping November', '2026-12-01', 'Jan 5, 2027'],
  ['an Entry dated ahead', '2027-01-02', 'Feb 5, 2027'],
] as const) {
  test(`shows ${next} after ${name}`, async ({ page }) => {
    test.slow();
    const title = await startWithNovemberMissed(page);

    await enter(page, title, day);

    await expectListedRowDay(page, title, next);
  });
}

for (const [rule, day, next] of [
  [yearly('2026-03-02'), '2026-12-09', 'Mar 2, 2027'],
  [yearly('2026-03-02'), '2025-12-31', 'Mar 2'],
] as readonly (readonly [Rule, string, string])[]) {
  test(`shows ${next} for a yearly one after an Entry of ${day}`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Insurance');
    await startOn(page);
    await saveRecurring(page, recurring(title), rule);

    await enter(page, title, day);

    await expectListedRowDay(page, title, next);
  });
}

test('comes back to the missing month after the Entry is deleted', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);
  const memo = await enter(page, title, '2026-11-05');
  await expectListedRowDay(page, title, 'Dec 5');

  await deleteListed(listedEntry(page, memo));

  await expect(listedEntry(page, memo)).toHaveCount(0);
  await expectListedRowDay(page, title, 'Nov 5');
});

test('comes back to the missing month after the Entry\'s Title is edited', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);
  const memo = await enter(page, title, '2026-11-05');
  await expectListedRowDay(page, title, 'Dec 5');

  const dialog = await openEditEntry(listedEntry(page, memo));
  await titleField(dialog).fill(uniqueTitle('Something else'));
  await saveEdit(dialog);

  await expectListedRowDay(page, title, 'Nov 5');
});

test('comes back to the missing month after the Entry is moved to another month', async ({ page }) => {
  test.slow();
  const title = await startWithNovemberMissed(page);
  const memo = await enter(page, title, '2026-11-05');
  await expectListedRowDay(page, title, 'Dec 5');

  await changeEntryDay(page, memo, '2026-10-05');

  await expectListedRowDay(page, title, 'Nov 5');
});
