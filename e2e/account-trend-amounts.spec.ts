import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  barsOfTrend,
  expectDays,
  expectNoTrend,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
} from './account-trend';
import { TYPE_COLOUR } from './account-type-cues';
import { fixToday } from './date-presets';
import { deleteListed, entryOn, listedEntry, openEditEntry, AMOUNT_NAME, saveEdit } from './entries';
import { resultFor, results } from './entry-search';
import { earned, showStatement, spent, statementTable } from './income-statement';
import { amountCell } from './report-tables';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH } from './routes';

const FROM = '2026-06-10';

const TO = '2026-06-14';

const RANGE = { from: FROM, to: TO } as const;

test('draws an expense Account each day of the range on its own, with days of no Entry at 0, several Entries on a day added up, a negative day below 0 and Entries outside the range left out', async ({
  page,
}) => {
  test.slow();
  await signInWithEntries(page, [
    spent('2026-06-09', `Before ${randomUUID()}`, '9000'),
    spent(FROM, `First ${randomUUID()}`, '1000'),
    spent('2026-06-12', `Twice one ${randomUUID()}`, '2000'),
    spent('2026-06-12', `Twice two ${randomUUID()}`, '500'),
    entryOn('2026-06-13', `Refund ${randomUUID()}`, 'Cash', 'Food', '700'),
    spent(TO, `Last ${randomUUID()}`, '300'),
    spent('2026-06-15', `After ${randomUUID()}`, '8000'),
  ]);

  await openSearched(page, { account: 'Food', ...RANGE });

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '3,100' });
  await expectDays(page, [
    [FROM, '1,000'],
    ['2026-06-11', '0'],
    ['2026-06-12', '2,500'],
    ['2026-06-13', '-700'],
    [TO, '300'],
  ]);
});

test('draws a revenue Account as the amount of each day, up when it earned', async ({ page }) => {
  await signInWithEntries(page, [
    earned(FROM, `Pay ${randomUUID()}`, '3000'),
    earned('2026-06-11', `More pay ${randomUUID()}`, '200'),
  ]);

  await openSearched(page, { account: 'Salary', from: FROM, to: '2026-06-12' });

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '3,200' });
  await expectDays(page, [
    [FROM, '3,000'],
    ['2026-06-11', '200'],
    ['2026-06-12', '0'],
  ]);
});

test('points down when a refund is larger than the spending of the range', async ({ page }) => {
  await signInWithEntries(page, [
    spent(FROM, `Spend ${randomUUID()}`, '100'),
    entryOn(FROM, `Refund ${randomUUID()}`, 'Cash', 'Food', '700'),
  ]);

  await openSearched(page, { account: 'Food', from: FROM, to: FROM });

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'down', change: '600' });
  await expectDays(page, [[FROM, '-600']]);
});

test('draws the chart, with no arrow, for matching Entries that net to 0', async ({ page }) => {
  await signInWithEntries(page, [
    spent(FROM, `Spend ${randomUUID()}`, '700'),
    entryOn(FROM, `Refund ${randomUUID()}`, 'Cash', 'Food', '700'),
  ]);

  await openSearched(page, { account: 'Food', from: FROM, to: FROM });

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'none', change: '0' });
  await expectDays(page, [[FROM, '0']]);
});

test('counts future-dated Entries, and nets an Entry that names the Account on both Sides', async ({ page }) => {
  await signInWithEntries(page, [
    {
      day: '2098-06-10',
      memo: `Both sides ${randomUUID()}`,
      lines: [
        { side: 'Debit', account: 'Food', amount: '500' },
        { side: 'Credit', account: 'Food', amount: '200' },
        { side: 'Credit', account: 'Cash', amount: '300' },
      ],
    },
  ]);

  await openSearched(page, { account: 'Food', from: '2098-06-10', to: '2098-06-11' });

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '300' });
  await expectDays(page, [
    ['2098-06-10', '300'],
    ['2098-06-11', '0'],
  ]);
});

test('leaves out a deleted Entry and counts the replacement of a corrected one', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const corrected = `Corrected ${run}`;
  const removed = `Removed ${run}`;
  await signInWithEntries(page, [spent(FROM, corrected, '1000'), spent(FROM, removed, '4000')]);
  await openSearched(page, { account: 'Food', from: FROM, to: FROM });
  await expectDays(page, [[FROM, '5,000']]);

  await deleteListed(listedEntry(page, removed));
  const dialog = await openEditEntry(listedEntry(page, corrected));
  await dialog.getByLabel(AMOUNT_NAME).fill('1500');
  await saveEdit(dialog);
  await expect(listedEntry(page, removed)).toHaveCount(0);

  await page.reload();
  await expect(resultFor(page, corrected)).toHaveCount(1);
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '1,500' });
  await expectDays(page, [[FROM, '1,500']]);
});

test('narrows the amounts of each day to the Entries a Description or a memo matches', async ({ page }) => {
  const run = randomUUID();
  await signInWithEntries(page, [
    { ...spent(FROM, `Lunch memo ${run}`, '100'), title: 'Lunch' },
    { ...spent(FROM, `Taxi memo ${run}`, '900'), title: 'Taxi' },
  ]);

  await openSearched(page, { account: 'Food', from: FROM, to: FROM, title: 'Lunch' });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await expectDays(page, [[FROM, '100']]);

  await openSearched(page, { account: 'Food', from: FROM, to: FROM, memo: `Taxi memo ${run}` });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '900' });
  await expectDays(page, [[FROM, '900']]);
});

test('shows no panel when nothing matches an expense or revenue search', async ({ page }) => {
  await signInWithEntries(page, [spent(FROM, `Spend ${randomUUID()}`, '100')]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });

  await openSearched(page, { account: 'Salary', ...RANGE });

  await expect(results(page)).toContainText(/match/i);
  await expectNoTrend(page);
});

test('shows no chart with no Account, on a visit with no query and on a refused search', async ({ page }) => {
  test.slow();
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(FROM, memo, '100')]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });

  await openSearched(page, RANGE);
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectNoTrend(page);

  await fixToday(page, TO);
  await page.goto(ENTRY_SEARCH_PATH);
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectNoTrend(page);

  await page.goto(await searchPath(page, { account: 'Food', from: '2026-06-30', to: '2026-06-01' }));
  await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
  await expectNoTrend(page);
});

test('adds up to the Income statement row of a revenue and an expense Account over the same range', async ({ page }) => {
  test.slow();
  await signInWithEntries(page, [
    earned(FROM, `Pay ${randomUUID()}`, '3000'),
    earned(TO, `More pay ${randomUUID()}`, '250'),
    spent(FROM, `Spend ${randomUUID()}`, '1100'),
    spent(TO, `Spend again ${randomUUID()}`, '45'),
    spent('2026-06-20', `Later ${randomUUID()}`, '9999'),
  ]);
  const rows = [
    ['Salary', 'Revenue', '3,250'],
    ['Food', 'Expenses', '1,145'],
  ] as const;

  for (const [account, table, total] of rows) {
    await openSearched(page, { account, ...RANGE });
    await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: total });
    await page.goto(INCOME_STATEMENT_PATH);
    await showStatement(page, FROM, TO);
    await expect(amountCell(statementTable(page, table), account)).toHaveText(total);
  }
});

const BARS = [
  { account: 'Salary', colour: 'rgb(85, 125, 16)' },
  { account: 'Food', colour: TYPE_COLOUR.Expenses },
] as const;

for (const { account, colour } of BARS) {
  test(`draws the ${account} bars in the bar colour of its Account type`, async ({ page }) => {
    await signInWithEntries(page, [
      earned(FROM, `Pay ${randomUUID()}`, '3000'),
      spent(FROM, `Spend ${randomUUID()}`, '100'),
    ]);

    await openSearched(page, { account, ...RANGE });

    await expect(barsOfTrend(page)).toHaveCount(1);
    await expect(barsOfTrend(page)).toHaveCSS('fill', colour);
  });
}
