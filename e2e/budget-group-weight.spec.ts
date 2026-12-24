import { expect, test, type Locator } from '@playwright/test';
import {
  amountField,
  budgetTable,
  figureCell,
  IN_JUNE,
  IN_MAY,
  JUNE,
  openPlan,
  planBudget,
  signInForBudget,
} from './budget';
import { memoOf, postEntries } from './entries';
import { spent } from './income-statement';

const GROUP = 'Living expenses';

type Weighed = {
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Weighed) => { readonly fontWeight: string } } | null;
  };
};

const weightOf = (element: Locator): Promise<number> =>
  element.evaluate((each: Weighed) =>
    Number.parseFloat(each.ownerDocument.defaultView?.getComputedStyle(each).fontWeight ?? ''),
  );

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
      weightOf(
        (await figureCell(expenses, row, column))
          .getByText(figure, { exact: true })
          .filter({ visible: true })
          .first(),
      );
    expect(await shown(GROUP), `the ${column} of ${GROUP}`).toBeGreaterThan(await shown('Food'));
  }

  await openPlan(page, JUNE);
  const total = (await figureCell(expenses, GROUP, 'Budget')).getByText('5,000', { exact: true });
  const lastMonth = (await figureCell(expenses, 'Food', 'Last month')).getByText('2,000', { exact: true });

  expect(await weightOf(total)).toBeGreaterThan(await weightOf(amountField(page, 'Food')));
  expect(await weightOf(total)).toBeGreaterThan(await weightOf(lastMonth));
});
