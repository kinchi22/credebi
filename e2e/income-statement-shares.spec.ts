import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { added, entryOn, postEntries, type TwoLineEntry } from './entries';
import { statementTable } from './income-statement';
import { accountLink, groupControl } from './report-tables';
import { ENTRY_SEARCH_WITH_QUERY, INCOME_STATEMENT_PATH as STATEMENT, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import {
  expectHiddenShareHeader,
  expectNoShares,
  expectShareColumn,
  expectShares,
  NO_SHARE,
} from './shares';
import { PHONE, WIDE } from './viewport';

const IN_JUNE = '2026-06-15';

const IN_JULY = '2026-07-15';

const JUNE = `${STATEMENT}?from=2026-06-01&to=2026-06-30`;

const JULY = `${STATEMENT}?from=2026-07-01&to=2026-07-31`;

const spent = (day: string, memo: string, amount: string, account: string): TwoLineEntry =>
  entryOn(day, memo, account === 'Food' || account === 'Transportation' ? account : added(account), 'Cash', amount);

const earned = (day: string, memo: string, amount: string, account: string): TwoLineEntry =>
  entryOn(day, memo, 'Cash', account === 'Salary' ? account : added(account), amount);

async function signInWithAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(SETTINGS_PATH);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Tips', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
}

async function signInWithMixedStatement(page: Page, ...more: readonly TwoLineEntry[]): Promise<void> {
  const run = randomUUID();
  await signInWithAccounts(page);
  await postEntries(page, [
    earned(IN_JUNE, `Salary ${run}`, '6000', 'Salary'),
    earned(IN_JUNE, `Base ${run}`, '4000', 'Base pay'),
    spent(IN_JUNE, `Food ${run}`, '50000', 'Food'),
    spent(IN_JUNE, `Bus ${run}`, '50000', 'Transportation'),
    spent(IN_JUNE, `Rent ${run}`, '150000', 'Rent'),
    ...more,
  ]);
}

const REVENUE_SHARES = { Salary: '60.0%', Pay: '40.0%', 'Base pay': '40.0%' } as const;

const EXPENSE_SHARES = {
  Rent: '60.0%',
  'Living expenses': '40.0%',
  Food: '20.0%',
  Transportation: '20.0%',
  'Other living expenses': '0.0%',
} as const;

test('shows each revenue and expense Account and Account group its Share of total revenue or total expense, an Account inside a group of its type and not of the group, and no Share beside a total', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);

  await expectShares(statementTable(page, 'Revenue'), REVENUE_SHARES);
  await expectShares(statementTable(page, 'Expenses'), EXPENSE_SHARES);
  await expectNoShares(statementTable(page, 'Revenue'), ['Total revenue']);
  await expectNoShares(statementTable(page, 'Expenses'), ['Total expense']);
  await expectNoShares(statementTable(page, 'Totals'), ['Total revenue', 'Total expense', 'Net income']);
});

test('keeps the Share of a Collapsed group and every other Share unchanged when a group is collapsed or expanded', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);
  await expectShares(statementTable(page, 'Expenses'), EXPENSE_SHARES);

  await groupControl(statementTable(page, 'Expenses'), 'Living expenses').click();
  await expect(groupControl(statementTable(page, 'Expenses'), 'Living expenses')).toHaveAttribute('aria-expanded', 'false');
  await groupControl(statementTable(page, 'Revenue'), 'Pay').click();
  await expect(groupControl(statementTable(page, 'Revenue'), 'Pay')).toHaveAttribute('aria-expanded', 'false');

  await expectShares(statementTable(page, 'Expenses'), { Rent: '60.0%', 'Living expenses': '40.0%' });
  await expectShares(statementTable(page, 'Revenue'), { Salary: '60.0%', Pay: '40.0%' });

  await groupControl(statementTable(page, 'Expenses'), 'Living expenses').click();
  await groupControl(statementTable(page, 'Revenue'), 'Pay').click();

  await expectShares(statementTable(page, 'Expenses'), EXPENSE_SHARES);
  await expectShares(statementTable(page, 'Revenue'), REVENUE_SHARES);
});

test('follows the selected range with its Shares and shows a dash on every row of an Account type whose total is 0', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithMixedStatement(page, spent(IN_JULY, `July food ${run}`, '50000', 'Food'));

  await page.goto(JULY);

  await expectShares(statementTable(page, 'Expenses'), {
    Rent: '0.0%',
    'Living expenses': '100.0%',
    Food: '100.0%',
    Transportation: '0.0%',
    'Other living expenses': '0.0%',
  });
  await expectShares(statementTable(page, 'Revenue'), {
    Salary: NO_SHARE,
    Pay: NO_SHARE,
    'Base pay': NO_SHARE,
    Tips: NO_SHARE,
  });

  await page.goto(JUNE);

  await expectShares(statementTable(page, 'Expenses'), EXPENSE_SHARES);
  await expectShares(statementTable(page, 'Revenue'), { ...REVENUE_SHARES, Tips: '0.0%' });
});

test('shows a Share to one decimal place, rounded and grouped, unclamped above 100% and below 0%, with a Share that rounds to zero as 0.0% and never -0.0%', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signInWithAccounts(page);
  await postEntries(page, [
    earned(IN_JUNE, `Salary ${run}`, '1000', 'Salary'),
    earned(IN_JUNE, `Base ${run}`, '2000', 'Base pay'),
    entryOn(IN_JUNE, `Tips back ${run}`, added('Tips'), 'Cash', '1'),
    spent(IN_JUNE, `Food ${run}`, '3125', 'Food'),
    entryOn(IN_JUNE, `Refund ${run}`, 'Cash', 'Transportation', '2875'),
  ]);

  await page.goto(JUNE);

  await expectShares(statementTable(page, 'Revenue'), {
    Salary: '33.3%',
    Pay: '66.7%',
    'Base pay': '66.7%',
    Tips: '0.0%',
  });
  await expectShares(statementTable(page, 'Expenses'), {
    'Living expenses': '100.0%',
    Food: '1,250.0%',
    Transportation: '-1,150.0%',
    'Other living expenses': '0.0%',
    Rent: '0.0%',
  });
  await expect(statementTable(page, 'Revenue')).not.toContainText('-0.0%');
});

test('names the Share column of each table for assistive technology without showing a header row', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);

  await expectHiddenShareHeader(statementTable(page, 'Expenses'), 'Share of total expense');
  await expectHiddenShareHeader(statementTable(page, 'Revenue'), 'Share of total revenue');
});

test('sets each Share in a column of its own after its amount, right-aligned and aligned with the others, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    await expectShareColumn(statementTable(page, 'Expenses'), Object.keys(EXPENSE_SHARES));
    await expectShareColumn(statementTable(page, 'Revenue'), Object.keys(REVENUE_SHARES));
  }
});

test('keeps an Account name opening its Entry search with Shares shown', async ({ page }) => {
  test.slow();
  await signInWithMixedStatement(page);
  await page.goto(JUNE);
  await expectShares(statementTable(page, 'Expenses'), EXPENSE_SHARES);

  await accountLink(page, 'Expenses', 'Food').click();

  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});
