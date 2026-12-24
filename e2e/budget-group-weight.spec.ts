import { expect, test, type Locator } from '@playwright/test';
import {
  amountField,
  budgetTable,
  IN_JUNE,
  IN_MAY,
  JUNE,
  openPlan,
  planBudget,
  shownFigure,
  signInForBudget,
} from './budget';
import { memoOf, postEntries } from './entries';
import { spent } from './income-statement';
import { textStyle } from './shares';

const GROUP = 'Living expenses';

const weightOf = async (element: Locator): Promise<number> => (await textStyle(element)).fontWeight;

test("sets the figures of an Account group's row bolder than an Account's, on the Budget page and in the plan", async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [
    spent(IN_MAY, memoOf('May market'), '2000'),
    spent(IN_JUNE, memoOf('Market'), '1000'),
  ]);
  await planBudget(page, JUNE, { Food: '5000' });
  const expenses = budgetTable(page, 'Expenses');

  for (const [column, figure] of [
    ['Budget', '5,000'],
    ['Actual', '1,000'],
    ['Difference', '4,000'],
    ['Percentage', '20%'],
  ] as const) {
    const shown = async (row: string): Promise<number> =>
      weightOf(await shownFigure(expenses, row, column, figure));
    expect(await shown(GROUP), `the ${column} of ${GROUP}`).toBeGreaterThan(await shown('Food'));
  }

  await openPlan(page, JUNE);
  const total = await shownFigure(expenses, GROUP, 'Budget', '5,000');
  const lastMonth = await shownFigure(expenses, 'Food', 'Last month', '2,000');

  expect(await weightOf(total)).toBeGreaterThan(await weightOf(amountField(page, 'Food')));
  expect(await weightOf(total)).toBeGreaterThan(await weightOf(lastMonth));
});
