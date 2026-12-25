import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { legendItem, trendRangePath } from './assets-and-liabilities-trend';
import { budgetPath, budgetTable, signInForBudget } from './budget';
import { intoCash, postEntries } from './entries';
import { expectPeriod, showStatement, statementTable } from './income-statement';
import { groupControl } from './report-tables';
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

const JUNE_PERIOD = ['2026-06-01', '2026-06-30'] as const;

const MAY_PERIOD = ['2026-05-01', '2026-05-31'] as const;

const JUNE_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...JUNE_PERIOD);

const MAY_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...MAY_PERIOD);

async function toggleAndAwaitSave(page: Page, control: Locator): Promise<void> {
  const answered = answeredServerAction(page);
  await control.click();
  await answered;
}

async function followSidebarLink(page: Page, path: string): Promise<void> {
  await linkTo(sidebar(page), path).click();
  await expect(page).toHaveURL(path);
}

async function goBackUntil(
  page: Page,
  { from, to }: { readonly from: string; readonly to: string },
  shown: () => Promise<void>,
): Promise<void> {
  await expect(async () => {
    await page.goBack();
    await expect(page).toHaveURL(to);
    try {
      await shown();
    } catch (error) {
      await page.goForward();
      await expect(page).toHaveURL(from);
      throw error;
    }
  }).toPass({ timeout: 20_000 });
}

const expectCollapsed = (control: Locator): Promise<void> =>
  expect(control).toHaveAttribute('aria-expanded', 'false', { timeout: 2000 });

const statementLivingExpenses = (page: Page): Locator =>
  groupControl(statementTable(page, 'Expenses'), 'Living expenses');

const budgetLivingExpenses = (page: Page): Locator => groupControl(budgetTable(page, 'Expenses'), 'Living expenses');

const cashAndDeposits = (page: Page): Locator => groupControl(reportTable(page, 'Assets'), 'Cash and deposits');

for (const [report, path, group] of [
  ['the Income statement', JUNE_STATEMENT, statementLivingExpenses],
  ['Assets and liabilities', `${ASSETS_AND_LIABILITIES_PATH}?date=${JUNE_PERIOD[1]}`, cashAndDeposits],
  ['the Budget page', budgetPath('2026-06'), budgetLivingExpenses],
] as const) {
  test(`shows a group of ${report} collapsed before leaving by a link as collapsed after going back`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await page.goto(path);
    await expect(group(page)).toHaveAttribute('aria-expanded', 'true');

    await toggleAndAwaitSave(page, group(page));
    await expect(group(page)).toHaveAttribute('aria-expanded', 'false');
    await followSidebarLink(page, ENTRIES_PATH);

    await goBackUntil(page, { from: ENTRIES_PATH, to: path }, () => expectCollapsed(group(page)));
  });
}

test('shows a line of the Assets and liabilities trend hidden before leaving by a link as hidden after going back', async ({ page }) => {
  const trend = trendRangePath('2026-06', '2026-07');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [intoCash('2026-06-15', `Paid in ${randomUUID()}`, '1000')]);
  await page.goto(trend);
  const netWorth = legendItem(page, 'Net worth');
  await expect(netWorth).toHaveAttribute('aria-pressed', 'true');

  await toggleAndAwaitSave(page, netWorth);
  await expect(netWorth).toHaveAttribute('aria-pressed', 'false');
  await followSidebarLink(page, ENTRIES_PATH);

  await goBackUntil(page, { from: ENTRIES_PATH, to: trend }, () =>
    expect(netWorth).toHaveAttribute('aria-pressed', 'false', { timeout: 2000 }),
  );
});

test('shows a group collapsed on a second period of the Income statement as collapsed on the first after going back, and on the second after going forward', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(JUNE_STATEMENT);
  await expect(statementLivingExpenses(page)).toHaveAttribute('aria-expanded', 'true');
  await showStatement(page, ...MAY_PERIOD);
  await expectPeriod(page, ...MAY_PERIOD);

  await toggleAndAwaitSave(page, statementLivingExpenses(page));
  await expect(statementLivingExpenses(page)).toHaveAttribute('aria-expanded', 'false');

  await goBackUntil(page, { from: MAY_STATEMENT, to: JUNE_STATEMENT }, async () => {
    await expectPeriod(page, ...JUNE_PERIOD);
    await expectCollapsed(statementLivingExpenses(page));
  });

  await page.goForward();
  await expect(page).toHaveURL(MAY_STATEMENT);
  await expectPeriod(page, ...MAY_PERIOD);
  await expect(statementLivingExpenses(page)).toHaveAttribute('aria-expanded', 'false');
});

test('shows a group collapsed on the Budget page as collapsed on the Income statement after going back to it', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(JUNE_STATEMENT);
  await expect(statementLivingExpenses(page)).toHaveAttribute('aria-expanded', 'true');
  await followSidebarLink(page, BUDGET_PATH);

  await toggleAndAwaitSave(page, budgetLivingExpenses(page));
  await expect(budgetLivingExpenses(page)).toHaveAttribute('aria-expanded', 'false');

  await goBackUntil(page, { from: BUDGET_PATH, to: JUNE_STATEMENT }, async () => {
    await expect(statementTable(page, 'Totals')).toBeVisible();
    await expectCollapsed(statementLivingExpenses(page));
  });
});
