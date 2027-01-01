import { expect, test } from '@playwright/test';
import { addAccount, BOOKS_OPEN, editAccount, showSettings } from './accounts';
import {
  budgetPath,
  budgetTable,
  budgetTo,
  expectBudgetPeriod,
  expectBudgetTable,
  expectFigure,
  expectFigures,
  NO_PERCENTAGE,
  planBudget,
  planButton,
  savePlan,
  showBudgetPeriod,
  signInForBudget,
  fillAmounts,
  withAllVariableParts,
  amountField,
} from './budget';
import { choosePreset, fixToday } from './date-presets';
import { added, deleteListed, entryOn, listedEntry, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { BUDGET_STEPS, nextPeriod, previousPeriod, step } from './period-step';
import { ENTRIES_PATH } from './routes';
import { expectNoWarning, expectWarning, spendIn } from './unbudgeted-months';
import { waitFrames } from './viewport';
import { expectFormTakesInput } from './loading-indicator';

const FRAMES_TO_FOLLOW = 60;

test('names every Unbudgeted month of a period, or only those among planned ones', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await spendIn(page, ['2025-01', '2025-02', '2025-03']);
  await page.goto(budgetPath('2025-01', '2025-03'));
  await expectWarning(page, 'Jan\u2013Mar 2025');

  await planBudget(page, '2025-02', { Food: '500' });
  await page.goto(budgetPath('2025-01', '2025-03'));
  await expectWarning(page, 'Jan 2025, Mar 2025');
});

test('names a single Unbudgeted month shown alone', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);

  await page.goto(budgetPath('2025-05'));

  await expectWarning(page, 'May 2025');
});

test('names a month to come that has actuals and no budget, and not the empty months around it', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2090-03']);

  await page.goto(budgetPath('2090-01', '2090-06'));

  await expectWarning(page, 'Mar 2090');
});

test('names a month with no budget whose revenue equals its expense, or whose expense actuals cancel out', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [
    earned('2025-05-10', memoOf('Pay'), '500'),
    spent('2025-05-10', memoOf('Market'), '500'),
    entryOn('2025-07-10', memoOf('Moved'), 'Food', 'Transportation', '300'),
  ]);

  await page.goto(budgetPath('2025-05'));
  await expectFigure(budgetTable(page, 'Summary'), 'Net income', 'Actual', '0');
  await expectWarning(page, 'May 2025');

  await page.goto(budgetPath('2025-07'));
  await expectFigure(budgetTable(page, 'Summary'), 'Total expenses', 'Actual', '0');
  await expectWarning(page, 'Jul 2025');
});

test('names a month whose only budget is for an Account not active in it, and not one where the Account is active for part of it', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: 'Pet care', activeFrom: BOOKS_OPEN });
  await planBudget(page, '2025-03', { 'Pet care': '100' });
  await planBudget(page, '2025-04', { 'Pet care': '100' });
  await spendIn(page, ['2025-03', '2025-04']);
  await page.goto(budgetPath('2025-03', '2025-04'));
  await expectNoWarning(page, 'Expenses', 'Pet care', 'Budget', '200');

  await showSettings(page);
  await editAccount(page, 'Expenses', 'Pet care', { activeUntil: '2025-03-15' });

  await page.goto(budgetPath('2025-03', '2025-04'));
  await expectWarning(page, 'Apr 2025');
  await page.goto(budgetPath('2025-04'));
  await expectWarning(page, 'Apr 2025');
  await page.goto(budgetPath('2025-03'));
  await expectNoWarning(page, 'Expenses', 'Pet care', 'Budget', '100');
});

test('names a month saved with every amount at 0, including one whose last budget was removed', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await spendIn(page, ['2025-05', '2025-06']);
  await planBudget(page, '2025-05', { Food: '0', Salary: '0' });
  await planBudget(page, '2025-06', { Food: '700' });
  await page.goto(budgetPath('2025-06'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Budget', '700');

  await planBudget(page, '2025-06', { Food: '' });

  await expectWarning(page, 'Jun 2025');
  await page.goto(budgetPath('2025-05', '2025-06'));
  await expectWarning(page, 'May\u2013Jun 2025');
});

test('warns of nothing over months with neither budgets nor actuals, past or to come', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await page.goto(budgetPath('2025-01', '2025-12'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');

  await spendIn(page, ['2025-06']);
  await planBudget(page, '2025-06', { Food: '700' });

  await page.goto(budgetPath('2025-01', '2025-12'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Actual', '100');
  await page.goto(budgetPath('2090-01'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');
});

test('warns of nothing for a month planned for revenue alone, for expense alone, or for some of its Accounts', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [
    spent('2025-01-10', memoOf('Market'), '100'),
    earned('2025-02-10', memoOf('Pay'), '900'),
    spent('2025-03-10', memoOf('Bus'), '50', 'Transportation'),
  ]);
  await planBudget(page, '2025-01', { Salary: '1000' });
  await planBudget(page, '2025-02', { Food: '200' });
  await planBudget(page, '2025-03', { Food: '300' });

  await page.goto(budgetPath('2025-01'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Actual', '100');
  await page.goto(budgetPath('2025-02'));
  await expectNoWarning(page, 'Revenue', 'Salary', 'Actual', '900');
  await page.goto(budgetPath('2025-03'));
  await expectNoWarning(page, 'Expenses', 'Transportation', 'Actual', '50');
  await page.goto(budgetPath('2025-01', '2025-03'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Budget', '500');
});

test('warns of nothing for a month whose expense was fully refunded', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [
    spent('2025-05-10', memoOf('Market'), '1000'),
    entryOn('2025-05-20', memoOf('Refund'), 'Cash', 'Food', '1000'),
  ]);

  await page.goto(budgetPath('2025-05'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Actual', '0');
  await page.goto(budgetPath('2025-04', '2025-06'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Actual', '0');
});

test('warns of nothing for a month with only transfers, a card repayment and loan principal', async ({ page }) => {
  await signInForBudget(page);
  await addAccount(page, 'Liabilities', { name: 'Loan', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    entryOn('2025-05-10', memoOf('Deposit'), 'Bank deposits', 'Cash', '1000'),
    entryOn('2025-05-11', memoOf('Repayment'), 'Credit card payable', 'Bank deposits', '300'),
    entryOn('2025-05-12', memoOf('Principal'), added('Loan'), 'Bank deposits', '200'),
  ]);

  await page.goto(budgetPath('2025-05'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');
  await page.goto(budgetPath('2025-04', '2025-06'));
  await expectNoWarning(page, 'Summary', 'Total revenue', 'Actual', '0');
});

test('follows the period submitted with Show, not one typed and not yet submitted', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await page.goto(budgetPath('2025-04'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');

  await budgetTo(page).fill('2025-05');
  await expect(budgetTo(page)).toHaveValue('202505');
  await waitFrames(page, FRAMES_TO_FOLLOW);
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');

  await showBudgetPeriod(page, '2025-04', '2025-05');
  await expectWarning(page, 'May 2025');

  await budgetTo(page).fill('2025-04');
  await expect(budgetTo(page)).toHaveValue('202504');
  await waitFrames(page, FRAMES_TO_FOLLOW);
  await expectWarning(page, 'May 2025');

  await showBudgetPeriod(page, '2025-04');
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');
});

test('follows the period chosen with a Date preset and with a Period step', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await fixToday(page, '2025-09-15');
  await page.goto(budgetPath('2025-04'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');

  await choosePreset(page, 'Quarter', 'Q2 2025');
  await expectBudgetPeriod(page, '2025-04', '2025-06');
  await expectWarning(page, 'May 2025');

  await step(page, nextPeriod(page), BUDGET_STEPS, ['2025-07', '2025-09']);
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');

  await step(page, previousPeriod(page), BUDGET_STEPS, ['2025-04', '2025-06']);
  await expectWarning(page, 'May 2025');
});

test('drops the warning once the month is planned', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await page.goto(budgetPath('2025-05'));
  await expectWarning(page, 'May 2025');

  await planButton(page).click();
  await expectFormTakesInput(amountField(page, 'Food'));
  await fillAmounts(page, { Food: '400' });
  await savePlan(page, '2025-05');

  await expectNoWarning(page, 'Expenses', 'Food', 'Budget', '400');
});

test('agrees with the books after an Entry is posted into an unplanned month and after it is deleted', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2025-05'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');
  const memo = memoOf('Passing');

  await postEntries(page, [spent('2025-05-10', memo, '100')]);
  await page.goto(budgetPath('2025-05'));
  await expectWarning(page, 'May 2025');

  await page.goto(ENTRIES_PATH);
  await deleteListed(listedEntry(page, memo));
  await expect(listedEntry(page, memo)).toHaveCount(0);
  await page.goto(budgetPath('2025-05'));
  await expectNoWarning(page, 'Summary', 'Total expenses', 'Actual', '0');
});

test('shows over a period with the warning the sums of its months shown one by one', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [
    spent('2025-01-10', memoOf('January'), '150'),
    earned('2025-01-10', memoOf('Pay'), '900'),
    spent('2025-02-10', memoOf('February'), '60'),
    spent('2025-03-10', memoOf('March'), '40'),
  ]);
  await planBudget(page, '2025-01', { Food: '100', Salary: '1000' });
  await planBudget(page, '2025-03', { Food: '200' });

  const months = [
    {
      month: '2025-01',
      food: ['100', '150', '50', '150%'],
      revenue: ['1,000', '900', '100', '90%'],
      net: ['900', '750', '150', '83%'],
    },
    {
      month: '2025-02',
      food: ['0', '60', '60', NO_PERCENTAGE],
      revenue: ['0', '0', '0', NO_PERCENTAGE],
      net: ['0', '-60', '60', NO_PERCENTAGE],
    },
    {
      month: '2025-03',
      food: ['200', '40', '160', '20%'],
      revenue: ['0', '0', '0', NO_PERCENTAGE],
      net: ['-200', '-40', '160', NO_PERCENTAGE],
    },
  ] as const;
  for (const { month, food, revenue, net } of months) {
    await page.goto(budgetPath(month));
    await expectBudgetTable(page, 'Summary', withAllVariableParts([
      ['Total revenue', ...revenue],
      ['Total expenses', ...food],
      ['Net income', ...net],
    ]));
    await expectFigures(budgetTable(page, 'Expenses'), [['Food', ...food]]);
    await expectFigures(budgetTable(page, 'Revenue'), [['Salary', ...revenue]]);
  }

  await page.goto(budgetPath('2025-01', '2025-03'));

  await expectWarning(page, 'Feb 2025');
  await expectBudgetTable(page, 'Summary', withAllVariableParts([
    ['Total revenue', '1,000', '900', '100', '90%'],
    ['Total expenses', '300', '250', '50', '83%'],
    ['Net income', '700', '650', '50', '93%'],
  ]));
  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '300', '250', '50', '83%']]);
  await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '1,000', '900', '100', '90%']]);
});

test("neither raises nor clears a User's warning by another User's budgets and actuals", async ({ page, browser }) => {
  test.slow();
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await planBudget(page, '2025-06', { Food: '600' });

  const context = await browser.newContext();
  const other = await context.newPage();
  await signInForBudget(other);
  await spendIn(other, ['2025-04', '2025-06']);
  await planBudget(other, '2025-05', { Food: '500' });
  await other.goto(budgetPath('2025-04', '2025-06'));
  await expectWarning(other, 'Apr 2025, Jun 2025');
  await context.close();

  await page.goto(budgetPath('2025-04', '2025-06'));
  await expectWarning(page, 'May 2025');
  await page.goto(budgetPath('2025-06'));
  await expectNoWarning(page, 'Expenses', 'Food', 'Budget', '600');
});
