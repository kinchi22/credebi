import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  budgetFrom,
  budgetPath,
  budgetTable,
  budgetTo,
  expectBudgetPeriod,
  expectFigure,
  IN_JUNE,
  main,
  periodForm,
  planBudget,
  showBudgetPeriod,
  showButton,
  signInForBudget,
} from './budget';
import { fixToday, trigger } from './date-presets';
import { expectRefusedAs, INVALID_MONTH } from './day-input';
import { memoOf, postEntries } from './entries';
import { spent } from './income-statement';
import { BUDGET_PATH, BUDGET_WITHOUT_QUERY, SIGN_IN_URL, withQuery } from './routes';
import { freshIdentifier, submitTestSignIn } from './session';
import { expectWithinPhone, PHONE } from './viewport';

const TODAY = '2026-09-15';

const BUDGETS: readonly (readonly [month: string, food: string])[] = [
  ['2026-07', '100'],
  ['2026-08', '200'],
  ['2026-09', '400'],
];

test('titles the form Budget period, with From month, To month, the Date presets and Show, and no other month field', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2026-07', '2026-09'));

  await expect(periodForm(page)).toBeVisible();
  await expect(budgetFrom(page)).toBeVisible();
  await expect(budgetTo(page)).toBeVisible();
  await expect(trigger(page)).toBeVisible();
  await expect(showButton(page)).toBeVisible();
  await expect(periodForm(page).getByRole('textbox')).toHaveCount(2);
  await expect(main(page).getByRole('form', { name: 'Budget month', exact: true })).toHaveCount(0);
  await expect(main(page).getByLabel('Month', { exact: true })).toHaveCount(0);
});

test("shows the month of the browser's day, From month and To month both that month, with no period in the address", async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  for (const [month, food] of BUDGETS) await planBudget(page, month, { Food: food });
  await fixToday(page, TODAY);

  await page.goto(BUDGET_PATH);

  await expectBudgetPeriod(page, '2026-09');
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '400');
  await expect(page).toHaveURL(BUDGET_WITHOUT_QUERY);
});

test('puts a chosen period into the address as from and to, which a reload, a bookmark and the back button keep', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  for (const [month, food] of BUDGETS) await planBudget(page, month, { Food: food });
  await fixToday(page, TODAY);
  await page.goto(BUDGET_PATH);
  await expectBudgetPeriod(page, '2026-09');
  const expenses = () => budgetTable(page, 'Expenses');

  await showBudgetPeriod(page, '2026-07', '2026-08');
  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: '2026-07', to: '2026-08' }));
  await expectFigure(expenses(), 'Food', 'Budget', '300');
  const bookmark = page.url();

  await showBudgetPeriod(page, '2026-07', '2026-09');
  await expectFigure(expenses(), 'Food', 'Budget', '700');
  await page.reload();
  await expectBudgetPeriod(page, '2026-07', '2026-09');
  await expectFigure(expenses(), 'Food', 'Budget', '700');

  await page.goBack();
  await expectBudgetPeriod(page, '2026-07', '2026-08');
  await expectFigure(expenses(), 'Food', 'Budget', '300');

  await page.goto(budgetPath('2026-09'));
  await expectFigure(expenses(), 'Food', 'Budget', '400');
  await page.goto(bookmark);
  await expectBudgetPeriod(page, '2026-07', '2026-08');
  await expectFigure(expenses(), 'Food', 'Budget', '300');
});

test('shows the current month for an address that gives month and no period, leaving the address as it was', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, '2019-01', { Food: '111' });
  await planBudget(page, '2026-09', { Food: '400' });
  await fixToday(page, TODAY);

  await page.goto(`${BUDGET_PATH}?month=2019-01`);

  await expectBudgetPeriod(page, '2026-09');
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '400');
  await expect(page).toHaveURL((url) => url.pathname === BUDGET_PATH && url.search === '?month=2019-01');
});

test('refuses a typed To month that is incomplete or does not exist, keeping what was typed and the period shown', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2026-07', '2026-09'));
  await expect(budgetTable(page, 'Summary')).toBeVisible();

  for (const typed of ['2026', '202613']) {
    await budgetTo(page).fill(typed);
    await showButton(page).click();
    await expectRefusedAs(budgetTo(page), 'en', INVALID_MONTH, 'YYYYMM');
    await expect(budgetTo(page)).toHaveValue(typed);
    await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: '2026-07', to: '2026-09' }));
  }
});

test('sends a signed-out visitor to sign-in and back to the period asked for', async ({ page }) => {
  await page.goto(budgetPath('2026-07', '2026-09'));
  await expect(page).toHaveURL(SIGN_IN_URL);

  await submitTestSignIn(page, freshIdentifier(), BOOKS_OPEN);

  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: '2026-07', to: '2026-09' }));
  await expectBudgetPeriod(page, '2026-07', '2026-09');
});

test('keeps the period form and a period of several months within the screen at 390px', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [spent(IN_JUNE, memoOf('Market'), '123456789')]);
  await planBudget(page, '2026-06', { Food: '987654321', Salary: '999999999' });
  await planBudget(page, '2026-07', { Food: '987654321', Salary: '999999999' });
  await page.setViewportSize(PHONE);

  await page.goto(budgetPath('2026-06', '2026-07'));

  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '1,975,308,642');
  for (const part of [periodForm(page), budgetFrom(page), budgetTo(page), trigger(page), showButton(page)]) {
    await expect(part).toBeVisible();
    await expectWithinPhone(page, part);
  }
  for (const name of ['Summary', 'Expenses', 'Revenue'] as const) {
    await expectWithinPhone(page, budgetTable(page, name));
  }
});
