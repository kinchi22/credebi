import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  barsOfTrend,
  BALANCE,
  CHANGE,
  expectDays,
  expectNoTrend,
  expectTrend,
  lineOfTrend,
  openSearched,
  signInWithEntries,
} from './account-trend';
import { reportTable, showReport } from './assets-and-liabilities';
import { TYPE_COLOUR } from './account-type-cues';
import { entryOn, intoCash, outOfCash } from './entries';
import { resultFor, results } from './entry-search';
import { amountCell } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH } from './routes';

const FROM = '2026-06-10';

const TO = '2026-06-14';

const RANGE = { from: FROM, to: TO } as const;

test('draws an asset Account as its balance at the end of each day, everything before the range included and carried over days with no Entry, below 0 when it is', async ({
  page,
}) => {
  test.slow();
  await signInWithEntries(page, [
    intoCash('2026-03-01', `Long before ${randomUUID()}`, '1000'),
    intoCash('2026-06-09', `Day before ${randomUUID()}`, '200'),
    intoCash(FROM, `First ${randomUUID()}`, '300'),
    outOfCash('2026-06-12', `Out ${randomUUID()}`, '2000'),
    intoCash('2026-06-12', `In ${randomUUID()}`, '100'),
    intoCash(TO, `Last ${randomUUID()}`, '50'),
    intoCash('2026-06-15', `After ${randomUUID()}`, '7000'),
  ]);

  await openSearched(page, { account: 'Cash', ...RANGE });

  await expectTrend(page, BALANCE, { direction: 'down', change: '1,550', balance: '-350' });
  await expectDays(page, [
    [FROM, '1,500'],
    ['2026-06-11', '1,500'],
    ['2026-06-12', '-400'],
    ['2026-06-13', '-400'],
    [TO, '-350'],
  ]);
});

const GROWING = [
  { account: 'Credit card payable', type: 'liability', debit: 'Food', credit: 'Credit card payable' },
  { account: 'Opening balance equity', type: 'equity', debit: 'Cash', credit: 'Opening balance equity' },
] as const;

for (const { account, type, debit, credit } of GROWING) {
  test(`draws ${type === 'equity' ? 'an' : 'a'} ${type} Account as its daily balance, pointing up when it grows`, async ({ page }) => {
    await signInWithEntries(page, [
      entryOn('2026-06-01', `Before ${randomUUID()}`, debit, credit, '400'),
      entryOn('2026-06-11', `Within ${randomUUID()}`, debit, credit, '600'),
    ]);

    await openSearched(page, { account, from: FROM, to: '2026-06-11' });

    await expectTrend(page, BALANCE, { direction: 'up', change: '600', balance: '1,000' });
    await expectDays(page, [
      [FROM, '400'],
      ['2026-06-11', '1,000'],
    ]);
  });
}

test('keeps a flat line, with no arrow, for a balance carried from before a range with no Entry', async ({ page }) => {
  await signInWithEntries(page, [intoCash('2026-05-01', `Before ${randomUUID()}`, '900')]);

  await openSearched(page, { account: 'Cash', from: FROM, to: '2026-06-12' });

  await expect(results(page)).toContainText(/match/i);
  await expectTrend(page, BALANCE, { direction: 'none', change: '0', balance: '900' });
  await expectDays(page, [
    [FROM, '900'],
    ['2026-06-11', '900'],
    ['2026-06-12', '900'],
  ]);
});

test('shows no panel for a balance with no Entry on or before the end of the range', async ({ page }) => {
  const memo = `Later ${randomUUID()}`;
  await signInWithEntries(page, [intoCash('2026-07-01', memo, '900')]);
  await openSearched(page, { account: 'Cash', from: FROM, to: '2026-07-01' });
  await expectTrend(page, BALANCE, { direction: 'up', change: '900', balance: '900' });

  await openSearched(page, { account: 'Cash', ...RANGE });

  await expect(results(page)).toContainText(/match/i);
  await expectNoTrend(page);
});

for (const term of ['title', 'memo'] as const) {
  test(`draws a balance Account narrowed by a ${term === 'title' ? 'Description' : 'memo'} as each day's change, with no balance anywhere`, async ({
    page,
  }) => {
    const run = randomUUID();
    await signInWithEntries(page, [
      intoCash('2026-05-01', `Before ${run}`, '5000'),
      { ...intoCash(FROM, `Wanted ${run}`, '300'), title: 'Wanted' },
      { ...intoCash(FROM, `Other ${run}`, '40'), title: 'Other' },
      { ...outOfCash('2026-06-12', `Wanted ${run} again`, '100'), title: 'Wanted' },
    ]);
    const narrowed = term === 'title' ? { title: 'Wanted' } : { memo: `Wanted ${run}` };

    await openSearched(page, { account: 'Cash', from: FROM, to: '2026-06-12', ...narrowed });

    await expectTrend(page, CHANGE, { direction: 'up', change: '200' });
    await expectDays(page, [
      [FROM, '300'],
      ['2026-06-11', '0'],
      ['2026-06-12', '-100'],
    ]);
  });
}

test('treats a blank Description and memo as no term', async ({ page }) => {
  await signInWithEntries(page, [
    intoCash('2026-05-01', `Before ${randomUUID()}`, '500'),
    intoCash(FROM, `Within ${randomUUID()}`, '100'),
  ]);

  await openSearched(page, { account: 'Cash', from: FROM, to: FROM, title: '   ', memo: '  ' });

  await expectTrend(page, BALANCE, { direction: 'up', change: '100', balance: '600' });
  await expectDays(page, [[FROM, '600']]);
});

test('tells the balance, the change and the amount apart in the heading', async ({ page }) => {
  const groceries = `Groceries ${randomUUID()}`;
  await signInWithEntries(page, [outOfCash(FROM, groceries, '100'), intoCash(FROM, `Seed ${randomUUID()}`, '500')]);

  await openSearched(page, { account: 'Cash', from: FROM, to: FROM });
  await expectTrend(page, BALANCE, { direction: 'up', change: '400', balance: '400' });

  await openSearched(page, { account: 'Cash', from: FROM, to: FROM, memo: groceries });
  await expectTrend(page, CHANGE, { direction: 'down', change: '100' });

  await openSearched(page, { account: 'Food', from: FROM, to: FROM });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
});

test('ends on the balance Assets and liabilities shows on that day', async ({ page }) => {
  test.slow();
  const memo = `On the day ${randomUUID()}`;
  await signInWithEntries(page, [
    intoCash('2026-01-05', `Long before ${randomUUID()}`, '12000'),
    outOfCash('2026-06-11', `Within ${randomUUID()}`, '2500'),
    intoCash(TO, memo, '30'),
    intoCash('2026-06-15', `After ${randomUUID()}`, '7777'),
  ]);

  await openSearched(page, { account: 'Cash', ...RANGE });
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectTrend(page, BALANCE, { direction: 'down', change: '2,470', balance: '9,530' });

  await page.goto(ASSETS_AND_LIABILITIES_PATH);
  await showReport(page, TO);
  await expect(amountCell(reportTable(page, 'Assets'), 'Cash')).toHaveText('9,530');
});

const TYPED = [
  { account: 'Cash', type: 'Assets', debit: 'Cash', credit: 'Opening balance equity' },
  { account: 'Credit card payable', type: 'Liabilities', debit: 'Food', credit: 'Credit card payable' },
  { account: 'Opening balance equity', type: 'Equity', debit: 'Cash', credit: 'Opening balance equity' },
] as const;

for (const { account, type, debit, credit } of TYPED) {
  test(`draws the ${account} line in its type's colour, and its daily changes as bars in that colour`, async ({ page }) => {
    const memo = `Colour ${randomUUID()}`;
    await signInWithEntries(page, [entryOn(FROM, memo, debit, credit, '600')]);

    await openSearched(page, { account, from: FROM, to: TO });
    await expect(lineOfTrend(page)).toHaveCSS('stroke', TYPE_COLOUR[type]);

    await openSearched(page, { account, from: FROM, to: TO, memo });
    await expect(barsOfTrend(page)).toHaveCount(1);
    await expect(barsOfTrend(page)).toHaveCSS('fill', TYPE_COLOUR[type]);
  });
}
