import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { budgetTable, signInForBudget } from './budget';
import {
  awaitingSave,
  budgetExpenses,
  COLLAPSIBLE_REPORTS,
  followSidebarLink,
  goBackTo,
  hideLine,
  JUNE_PERIOD,
  JUNE_STATEMENT,
  LIVING_EXPENSES,
  MAY_PERIOD,
  statementExpenses,
  TREND_CHOICES,
} from './display-choices';
import { expectPeriod, showStatement, statementTable } from './income-statement';
import { collapseGroup, groupControl } from './report-tables';
import { BUDGET_PATH, ENTRIES_PATH, INCOME_STATEMENT_PATH, rangePath } from './routes';
import { signIn } from './session';

const MAY_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...MAY_PERIOD);

async function goForwardTo(page: Page, path: string): Promise<void> {
  await page.goForward();
  await expect(page).toHaveURL(path);
}

for (const [report, path, table, group] of COLLAPSIBLE_REPORTS) {
  test(`shows an Account group of ${report} collapsed before leaving by a link as collapsed after going back`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await page.goto(path);
    const control = groupControl(table(page), group);
    await expect(control).toHaveAttribute('aria-expanded', 'true');

    await awaitingSave(page, () => collapseGroup(table(page), group));
    await followSidebarLink(page, ENTRIES_PATH);

    await goBackTo(page, path);
    await expect(control).toHaveAttribute('aria-expanded', 'false');
  });
}

for (const [trend, path, openWithSeriesShown] of TREND_CHOICES) {
  test(`shows a series of ${trend} hidden before leaving by a link as hidden after going back`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const series = await openWithSeriesShown(page);

    await awaitingSave(page, () => hideLine(series));
    await followSidebarLink(page, ENTRIES_PATH);

    await goBackTo(page, path);
    await expect(series).toHaveAttribute('aria-pressed', 'false');
  });
}

test('shows an Account group collapsed on a second period of the Income statement as collapsed on the first after going back, and on the second after going forward', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(JUNE_STATEMENT);
  const control = groupControl(statementExpenses(page), LIVING_EXPENSES);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await showStatement(page, ...MAY_PERIOD);
  await expectPeriod(page, ...MAY_PERIOD);

  await awaitingSave(page, () => collapseGroup(statementExpenses(page), LIVING_EXPENSES));

  await goBackTo(page, JUNE_STATEMENT);
  await expectPeriod(page, ...JUNE_PERIOD);
  await expect(control).toHaveAttribute('aria-expanded', 'false');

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

  await goBackTo(page, JUNE_STATEMENT);
  await expect(statementTable(page, 'Totals')).toBeVisible();
  await expect(control).toHaveAttribute('aria-expanded', 'false');
});
