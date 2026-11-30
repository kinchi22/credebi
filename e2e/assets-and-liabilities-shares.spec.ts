import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { added, entryOn, intoCash, postEntries, type TwoLineEntry } from './entries';
import { accountLink, collapseGroup, groupControl, reloadUntilExpanded } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH as REPORT, ENTRY_SEARCH_WITH_QUERY, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import {
  expectColumnHeaders,
  expectNoShares,
  expectShareColumn,
  expectShares,
  NO_SHARE,
} from './shares';
import { PHONE, WIDE } from './viewport';

const IN_JUNE = '2026-06-15';

const IN_JULY = '2026-07-15';

const JUNE_LAST = `${REPORT}?date=2026-06-30`;

const JULY_LAST = `${REPORT}?date=2026-07-31`;

const BEFORE_ANY_ENTRY = `${REPORT}?date=2026-05-31`;

const OPENING = 'Opening balance equity';

async function signInWithAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(SETTINGS_PATH);
  await addGroup(page, 'Liabilities', { name: 'Loans' });
  await addAccount(page, 'Liabilities', { name: 'Mortgage', group: 'Loans', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Liabilities', { name: 'Overdraft', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: 'Gold', activeFrom: BOOKS_OPEN });
}

async function signInWithMixedReport(page: Page, ...more: readonly TwoLineEntry[]): Promise<void> {
  const run = randomUUID();
  await signInWithAccounts(page);
  await postEntries(page, [
    intoCash(IN_JUNE, `Paid in ${run}`, '2000'),
    entryOn(IN_JUNE, `Banked ${run}`, 'Bank deposits', OPENING, '4000'),
    entryOn(IN_JUNE, `Bought gold ${run}`, added('Gold'), OPENING, '10000'),
    entryOn(IN_JUNE, `Mortgaged ${run}`, 'Cash', added('Mortgage'), '3000'),
    entryOn(IN_JUNE, `Carded ${run}`, 'Cash', 'Credit card payable', '1000'),
    ...more,
  ]);
}

const ASSET_SHARES = {
  'Cash and deposits': '50.0%',
  Cash: '30.0%',
  'Bank deposits': '20.0%',
  Gold: '50.0%',
} as const;

const LIABILITY_SHARES = {
  'Credit card payable': '25.0%',
  Loans: '75.0%',
  Mortgage: '75.0%',
  Overdraft: '0.0%',
} as const;

test('shows each asset and liability Account and Account group its Share of total assets or total liabilities, an Account inside a group of its type and not of the group, and no Share beside a total', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);

  await expectShares(reportTable(page, 'Assets'), ASSET_SHARES);
  await expectShares(reportTable(page, 'Liabilities'), LIABILITY_SHARES);
  await expectNoShares(reportTable(page, 'Assets'), ['Total assets']);
  await expectNoShares(reportTable(page, 'Liabilities'), ['Total liabilities']);
  await expectNoShares(reportTable(page, 'Totals'), ['Total assets', 'Total liabilities', 'Net worth']);
});

test('keeps the Share of a Collapsed group and every other Share unchanged when a group is collapsed or expanded', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  await expectShares(reportTable(page, 'Assets'), ASSET_SHARES);

  await collapseGroup(reportTable(page, 'Assets'), 'Cash and deposits');
  await collapseGroup(reportTable(page, 'Liabilities'), 'Loans');

  await expectShares(reportTable(page, 'Assets'), { 'Cash and deposits': '50.0%', Gold: '50.0%' });
  await expectShares(reportTable(page, 'Liabilities'), { Loans: '75.0%', 'Credit card payable': '25.0%' });

  await groupControl(reportTable(page, 'Assets'), 'Cash and deposits').click();
  await groupControl(reportTable(page, 'Liabilities'), 'Loans').click();

  await expectShares(reportTable(page, 'Assets'), ASSET_SHARES);
  await expectShares(reportTable(page, 'Liabilities'), LIABILITY_SHARES);
});

test('shows the Share of a group the server renders as a Collapsed group after a reload', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  await collapseGroup(reportTable(page, 'Assets'), 'Cash and deposits');

  await reloadUntilExpanded(page, groupControl(reportTable(page, 'Assets'), 'Cash and deposits'), false);

  await expectShares(reportTable(page, 'Assets'), { 'Cash and deposits': '50.0%', Gold: '50.0%' });
  await expectShares(reportTable(page, 'Liabilities'), LIABILITY_SHARES);
});

test('follows the selected day with its Shares and shows a dash on every row of an Account type whose total is 0', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithMixedReport(page, entryOn(IN_JULY, `More gold ${run}`, added('Gold'), OPENING, '10000'));

  await page.goto(JULY_LAST);

  await expectShares(reportTable(page, 'Assets'), {
    'Cash and deposits': '33.3%',
    Cash: '20.0%',
    'Bank deposits': '13.3%',
    Gold: '66.7%',
  });
  await expectShares(reportTable(page, 'Liabilities'), LIABILITY_SHARES);

  await page.goto(JUNE_LAST);

  await expectShares(reportTable(page, 'Assets'), ASSET_SHARES);

  await page.goto(BEFORE_ANY_ENTRY);

  await expectShares(reportTable(page, 'Assets'), {
    'Cash and deposits': NO_SHARE,
    Cash: NO_SHARE,
    'Bank deposits': NO_SHARE,
    Gold: NO_SHARE,
  });
  await expectShares(reportTable(page, 'Liabilities'), {
    'Credit card payable': NO_SHARE,
    Loans: NO_SHARE,
    Mortgage: NO_SHARE,
    Overdraft: NO_SHARE,
  });
});

test('shows a Share to one decimal place, rounded and grouped, unclamped above 100% and below 0%, with a Share that rounds to zero as 0.0% and never -0.0%', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithAccounts(page);
  await postEntries(page, [
    intoCash(IN_JUNE, `Paid in ${run}`, '126'),
    entryOn(IN_JUNE, `Overdrawn ${run}`, OPENING, 'Bank deposits', '2875'),
    entryOn(IN_JUNE, `Mortgaged ${run}`, 'Cash', added('Mortgage'), '2000'),
    entryOn(IN_JUNE, `Carded ${run}`, 'Cash', 'Credit card payable', '1000'),
    entryOn(IN_JUNE, `Repaid ${run}`, added('Overdraft'), 'Cash', '1'),
  ]);

  await page.goto(JUNE_LAST);

  await expectShares(reportTable(page, 'Assets'), {
    'Cash and deposits': '100.0%',
    Cash: '1,250.0%',
    'Bank deposits': '-1,150.0%',
    Gold: '0.0%',
  });
  await expectShares(reportTable(page, 'Liabilities'), {
    'Credit card payable': '33.3%',
    Loans: '66.7%',
    Mortgage: '66.7%',
    Overdraft: '0.0%',
  });
  await expect(reportTable(page, 'Liabilities')).not.toContainText('-0.0%');
});

test('names the Share column of each table for assistive technology without showing a header row', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);

  await expectColumnHeaders(reportTable(page, 'Assets'), 'Share of total assets');
  await expectColumnHeaders(reportTable(page, 'Liabilities'), 'Share of total liabilities');
});

test('sets each Share in a column of its own after its amount, right-aligned and aligned with the others, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE_LAST);
    await expectShareColumn(reportTable(page, 'Assets'), Object.keys(ASSET_SHARES));
    await expectShareColumn(reportTable(page, 'Liabilities'), Object.keys(LIABILITY_SHARES));
  }
});

test('keeps an Account name opening its Entry search with Shares shown', async ({ page }) => {
  test.slow();
  await signInWithMixedReport(page);
  await page.goto(JUNE_LAST);
  await expectShares(reportTable(page, 'Assets'), ASSET_SHARES);

  await accountLink(page, 'Assets', 'Gold').click();

  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});
