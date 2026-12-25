import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { legendItem, trendRangePath } from './assets-and-liabilities-trend';
import { budgetPath, budgetTable, IN_JUNE, JULY, JUNE, signInForBudget } from './budget';
import { intoCash, postEntries } from './entries';
import { expectPeriod, showStatement, statementTable } from './income-statement';
import { collapseGroup, groupControl } from './report-tables';
import {
  answeredServerAction,
  ASSETS_AND_LIABILITIES_PATH,
  BUDGET_PATH,
  ENTRIES_PATH,
  INCOME_STATEMENT_PATH,
  rangePath,
} from './routes';
import { signIn } from './session';
import { linkTo, sidebar } from './sidebar';

const JUNE_PERIOD = [`${JUNE}-01`, `${JUNE}-30`] as const;

const MAY_PERIOD = ['2026-05-01', '2026-05-31'] as const;

const JUNE_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...JUNE_PERIOD);

const MAY_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...MAY_PERIOD);

const LIVING_EXPENSES = 'Living expenses';

async function awaitingSave(page: Page, toggle: () => Promise<void>): Promise<void> {
  const answered = answeredServerAction(page);
  await toggle();
  await answered;
}

async function followSidebarLink(page: Page, path: string): Promise<void> {
  await linkTo(sidebar(page), path).click();
  await expect(page).toHaveURL(path);
}

async function goBackTo(page: Page, path: string): Promise<void> {
  await page.goBack();
  await expect(page).toHaveURL(path);
}

async function goForwardTo(page: Page, path: string): Promise<void> {
  await page.goForward();
  await expect(page).toHaveURL(path);
}

type Within = { readonly timeout?: number };

async function goBackAllowingOneLateRefresh(
  page: Page,
  { from, to }: { readonly from: string; readonly to: string },
  shown: (within: Within) => Promise<void>,
): Promise<void> {
  await goBackTo(page, to);
  try {
    await shown({ timeout: 2000 });
  } catch {
    await goForwardTo(page, from);
    await goBackTo(page, to);
    await shown({});
  }
}

const expectCollapsed = (control: Locator, within: Within): Promise<void> =>
  expect(control).toHaveAttribute('aria-expanded', 'false', within);

const statementExpenses = (page: Page): Locator => statementTable(page, 'Expenses');

const budgetExpenses = (page: Page): Locator => budgetTable(page, 'Expenses');

const assets = (page: Page): Locator => reportTable(page, 'Assets');

for (const [report, path, table, group] of [
  ['the Income statement', JUNE_STATEMENT, statementExpenses, LIVING_EXPENSES],
  ['Assets and liabilities', `${ASSETS_AND_LIABILITIES_PATH}?date=${JUNE_PERIOD[1]}`, assets, 'Cash and deposits'],
  ['the Budget page', budgetPath(JUNE), budgetExpenses, LIVING_EXPENSES],
] as const) {
  test(`shows an Account group of ${report} collapsed before leaving by a link as collapsed after going back`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await page.goto(path);
    const control = groupControl(table(page), group);
    await expect(control).toHaveAttribute('aria-expanded', 'true');

    await awaitingSave(page, () => collapseGroup(table(page), group));
    await followSidebarLink(page, ENTRIES_PATH);

    await goBackAllowingOneLateRefresh(page, { from: ENTRIES_PATH, to: path }, (within) => expectCollapsed(control, within));
  });
}

test('shows a line of the Assets and liabilities trend hidden before leaving by a link as hidden after going back', async ({ page }) => {
  const trend = trendRangePath(JUNE, JULY);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [intoCash(IN_JUNE, `Paid in ${randomUUID()}`, '1000')]);
  await page.goto(trend);
  const netWorth = legendItem(page, 'Net worth');
  await expect(netWorth).toHaveAttribute('aria-pressed', 'true');

  await awaitingSave(page, async () => {
    await netWorth.click();
    await expect(netWorth).toHaveAttribute('aria-pressed', 'false');
  });
  await followSidebarLink(page, ENTRIES_PATH);

  await goBackAllowingOneLateRefresh(page, { from: ENTRIES_PATH, to: trend }, (within) =>
    expect(netWorth).toHaveAttribute('aria-pressed', 'false', within),
  );
});

test('shows an Account group collapsed on a second period of the Income statement as collapsed on the first after going back, and on the second after going forward', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(JUNE_STATEMENT);
  const control = groupControl(statementExpenses(page), LIVING_EXPENSES);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await showStatement(page, ...MAY_PERIOD);
  await expectPeriod(page, ...MAY_PERIOD);

  await awaitingSave(page, () => collapseGroup(statementExpenses(page), LIVING_EXPENSES));

  await goBackAllowingOneLateRefresh(page, { from: MAY_STATEMENT, to: JUNE_STATEMENT }, async (within) => {
    await expectPeriod(page, ...JUNE_PERIOD);
    await expectCollapsed(control, within);
  });

  await goForwardTo(page, MAY_STATEMENT);
  await expectPeriod(page, ...MAY_PERIOD);
  await expect(control).toHaveAttribute('aria-expanded', 'false');
});

test('shows an Account group collapsed on the Budget page as collapsed on the Income statement after going back to it', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(JUNE_STATEMENT);
  const control = groupControl(statementExpenses(page), LIVING_EXPENSES);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await followSidebarLink(page, BUDGET_PATH);
  await expect(budgetTable(page, 'Summary')).toBeVisible();
  await expect(groupControl(budgetExpenses(page), LIVING_EXPENSES)).toHaveAttribute('aria-expanded', 'true');

  await awaitingSave(page, () => collapseGroup(budgetExpenses(page), LIVING_EXPENSES));

  await goBackAllowingOneLateRefresh(page, { from: BUDGET_PATH, to: JUNE_STATEMENT }, async (within) => {
    await expect(statementTable(page, 'Totals')).toBeVisible();
    await expectCollapsed(control, within);
  });
});
