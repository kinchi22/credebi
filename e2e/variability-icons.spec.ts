import { expect, test, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  BOOKS_OPEN,
  row,
  showEndedAccounts,
  showSettings,
} from './accounts';
import { budgetPath, budgetTable, IN_JUNE, JUNE, openPlan, planBudget, signInForBudget } from './budget';
import { endedButton } from './ended-account-mark';
import { added, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { accountLink } from './report-tables';
import { ENTRY_SEARCH_WITH_QUERY, INCOME_STATEMENT_PATH } from './routes';
import { signIn } from './session';
import {
  expectIcon,
  expectMarkAfterName,
  expectNoMark,
  fixedMark,
  fixedName,
  headerOf,
  signInWithFixedAccounts,
} from './variability';

const STATEMENT = `${INCOME_STATEMENT_PATH}?from=2026-06-01&to=2026-06-30`;

async function signInWithEntries(page: Page): Promise<void> {
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Rent'), '1000', added('Rent')),
    earned(IN_JUNE, memoOf('Retainer'), '5000', added('Retainer')),
  ]);
}

test('puts the anchor icon and its hidden text right after a fixed Account in Settings, and on no other Account or group', async ({ page }) => {
  await signInWithFixedAccounts(page);
  await showSettings(page);
  const expenses = accountType(page, 'Expenses');
  const revenue = accountType(page, 'Revenue');

  await expectMarkAfterName(row(expenses, 'Rent'), 'Rent');
  await expectMarkAfterName(row(revenue, 'Retainer'), 'Retainer');
  await expectNoMark(row(expenses, 'Food'));
  await expectNoMark(row(revenue, 'Salary'));
  await expectNoMark(row(accountType(page, 'Assets'), 'Cash'));
  await expect(fixedMark(expenses)).toHaveCount(1);
  await expect(fixedMark(revenue)).toHaveCount(1);
});

test('puts the icon after a fixed Account and beside each fixed total on the Income statement, its link still opening its Entry search', async ({ page }) => {
  await signInWithEntries(page);
  await page.goto(STATEMENT);
  const expenses = statementTable(page, 'Expenses');
  const revenue = statementTable(page, 'Revenue');

  await expectMarkAfterName(headerOf(expenses, fixedName('Rent')), 'Rent');
  await expectMarkAfterName(headerOf(revenue, fixedName('Retainer')), 'Retainer');
  await expectNoMark(headerOf(expenses, 'Food'));
  await expectNoMark(headerOf(revenue, 'Salary'));
  await expectIcon(headerOf(expenses, 'Fixed expenses'));
  await expectIcon(headerOf(revenue, 'Fixed revenue'));
  await expectNoMark(headerOf(expenses, 'Variable expenses'));
  await expectNoMark(headerOf(expenses, 'Total expenses'));
  await expect(fixedMark(statementTable(page, 'Totals'))).toHaveCount(0);

  await accountLink(page, 'Expenses', 'Rent').click();
  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});

test('puts the icon after a fixed Account and beside each fixed part on the Budget page, its link still opening its Entry search', async ({ page }) => {
  await signInWithEntries(page);
  await page.goto(budgetPath(JUNE));
  const expenses = budgetTable(page, 'Expenses');
  const summary = budgetTable(page, 'Summary');

  await expectMarkAfterName(headerOf(expenses, fixedName('Rent')), 'Rent');
  await expectMarkAfterName(headerOf(budgetTable(page, 'Revenue'), fixedName('Retainer')), 'Retainer');
  await expectNoMark(headerOf(expenses, 'Food'));
  await expectIcon(headerOf(summary, 'Fixed expenses'));
  await expectIcon(headerOf(summary, 'Fixed revenue'));
  await expectNoMark(headerOf(summary, 'Variable revenue'));
  await expectNoMark(headerOf(summary, 'Total revenue'));

  await accountLink(page, 'Expenses', 'Rent').click();
  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
});

test('puts the icon after a fixed Account and beside each fixed total in the Budget plan', async ({ page }) => {
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN, fixed: true });
  await openPlan(page, JUNE);
  const expenses = budgetTable(page, 'Expenses');
  const revenue = budgetTable(page, 'Revenue');

  await expectMarkAfterName(headerOf(expenses, fixedName('Rent')), 'Rent');
  await expectNoMark(headerOf(expenses, 'Food'));
  await expectIcon(headerOf(expenses, 'Fixed expenses'));
  await expectIcon(headerOf(revenue, 'Fixed revenue'));
  await expectNoMark(headerOf(revenue, 'Variable revenue'));
  await expectNoMark(headerOf(expenses, 'Total expenses'));
});

test('shows both the ended mark and the fixed icon on an ended fixed Account', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Old gym', activeFrom: BOOKS_OPEN, activeUntil: '2026-06-30', fixed: true });
  await postEntries(page, [spent(IN_JUNE, memoOf('Gym'), '700', added('Old gym'))]);
  await planBudget(page, JUNE, { 'Old gym': '700' });
  await showSettings(page);
  await showEndedAccounts(page).check();
  const listed = row(accountType(page, 'Expenses'), 'Old gym');

  await expect(endedButton(listed, 'Old gym')).toBeVisible();
  await expectIcon(listed);

  await page.goto(STATEMENT);
  await expectMarkAfterName(headerOf(statementTable(page, 'Expenses'), fixedName('Old gym')), 'Old gym');
});
