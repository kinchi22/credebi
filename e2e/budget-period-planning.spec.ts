import { expect, test, type Page } from '@playwright/test';
import {
  amountField,
  budgetPath,
  budgetTable,
  budgetTo,
  cancelButton,
  expectAmounts,
  expectBudgetPeriod,
  expectFigure,
  expectView,
  fillAmounts,
  main,
  planBudget,
  planButton,
  saveButton,
  savePlan,
  showButton,
  signInForBudget,
} from './budget';
import { fixToday } from './date-presets';
import { BUDGET_PATH, queryOf, withQuery } from './routes';

const PLAN_LINKS = 'a[href^="/budget/plan"]';

async function expectPeriodShown(page: Page, from: string, to: string): Promise<void> {
  await expectBudgetPeriod(page, from, to);
  await expect(budgetTable(page, 'Summary')).toBeVisible();
  await expect(budgetTable(page, 'Expenses')).toBeVisible();
}

async function expectNoPlan(page: Page): Promise<void> {
  await expect(planButton(page)).toHaveCount(0);
  await expect(main(page).locator(PLAN_LINKS)).toHaveCount(0);
}

test('offers Plan budget for a period of a single month, opening the plan of that month at its own address', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, '2025-10', { Food: '100' });
  await planBudget(page, '2025-11', { Food: '200' });
  await page.goto(budgetPath('2025-10'));
  await expectPeriodShown(page, '2025-10', '2025-10');

  await planButton(page).click();

  await expect(saveButton(page)).toBeVisible();
  await expect(page).toHaveURL(withQuery(`${BUDGET_PATH}/plan`, { month: '2025-10' }));
  expect([...queryOf(page).keys()]).toEqual(['month']);
  await expectAmounts(page, { Food: 100 });
});

test('offers no Plan budget for a period of several months', async ({ page }) => {
  await signInForBudget(page);

  for (const [from, to] of [
    ['2025-10', '2025-11'],
    ['2025-01', '2025-12'],
  ] as const) {
    await page.goto(budgetPath(from, to));
    await expectPeriodShown(page, from, to);
    await expectNoPlan(page);
  }
});

test('decides Plan budget by the period shown, not by one typed and not yet submitted', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2025-10'));
  await expectPeriodShown(page, '2025-10', '2025-10');
  await expect(planButton(page)).toBeVisible();

  await budgetTo(page).fill('2025-12');
  await expect(budgetTo(page)).toHaveValue('202512');
  await expect(planButton(page)).toBeVisible();

  await showButton(page).click();
  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: '2025-10', to: '2025-12' }));
  await expectPeriodShown(page, '2025-10', '2025-12');
  await expectNoPlan(page);

  await budgetTo(page).fill('2025-10');
  await expect(budgetTo(page)).toHaveValue('202510');
  await expectNoPlan(page);

  await showButton(page).click();
  await expectView(page, '2025-10');
});

test('returns to the month planned, shown alone, on Save and on Cancel', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await fixToday(page, '2026-09-15');
  await page.goto(BUDGET_PATH);
  await expectPeriodShown(page, '2026-09', '2026-09');

  await planButton(page).click();
  await cancelButton(page).click();
  await expectView(page, '2026-09');
  await expectPeriodShown(page, '2026-09', '2026-09');

  await planButton(page).click();
  await fillAmounts(page, { Food: '4000' });
  await savePlan(page, '2026-09');
  await expectPeriodShown(page, '2026-09', '2026-09');
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');

  await page.goto(`${BUDGET_PATH}/plan?month=2025-03`);
  await expect(amountField(page, 'Food')).toBeVisible();
  await cancelButton(page).click();
  await expectView(page, '2025-03');
  await expectPeriodShown(page, '2025-03', '2025-03');
});
