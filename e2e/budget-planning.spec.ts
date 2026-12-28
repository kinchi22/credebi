import { expect, test, type Locator, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import {
  amountField,
  budgetPath,
  budgetRow,
  budgetTable,
  cancelButton,
  expectAmounts,
  expectFigure,
  expectFigures,
  expectView,
  fillAmounts,
  fillButton,
  figureCell,
  IN_JUNE,
  IN_MAY,
  JULY,
  JUNE,
  main,
  MAY,
  openPlan,
  planBudget,
  planButton,
  saveButton,
  savePlan,
  signInForBudget,
  type BudgetTableName,
} from './budget';
import { validationMessage } from './day-input';
import { added, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { collapseGroup, reloadUntilExpanded, groupControl } from './report-tables';
import { abortServerActions, failedServerAction, holdServerActions } from './routes';
import { signIn } from './session';
import { PHONE, scrollToEnd, WIDE_BELOW_SPLIT } from './viewport';

const lastMonthHeads = (page: Page): Locator =>
  main(page).getByRole('columnheader', { name: 'Last month', exact: true });

async function expectPlanned(
  page: Page,
  table: BudgetTableName,
  rows: Readonly<Record<string, string>>,
): Promise<void> {
  for (const [name, figure] of Object.entries(rows)) {
    await expectFigure(budgetTable(page, table), name, 'Budget', figure);
  }
}

async function signInWithSideIncomes(page: Page): Promise<void> {
  await signInForBudget(page);
  for (const number of Array.from({ length: 12 }, (_, index) => index + 1)) {
    await addAccount(page, 'Revenue', { name: `Side income ${String(number)}`, activeFrom: BOOKS_OPEN });
  }
}

async function expectSummaryInViewAtTheEnd(page: Page): Promise<void> {
  await scrollToEnd(page);
  await expect(amountField(page, 'Salary')).not.toBeInViewport();
  for (const name of ['Total revenue', 'Total expenses', 'Net income']) {
    await expect(budgetTable(page, 'Summary').getByRole('rowheader', { name, exact: true })).toBeInViewport();
  }
}

test('plans every revenue and expense Account of the month in one place, expense above revenue below 1280px, with every group open', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await page.goto(budgetPath(JUNE));
  await collapseGroup(budgetTable(page, 'Expenses'), 'Living expenses');
  await reloadUntilExpanded(page, groupControl(budgetTable(page, 'Expenses'), 'Living expenses'), false);

  await planButton(page).click();

  for (const account of ['Food', 'Transportation', 'Other living expenses', 'Salary', 'Base pay']) {
    await expect(amountField(page, account)).toBeVisible();
    await expect(amountField(page, account)).toHaveAccessibleName(new RegExp(account));
  }
  await expect(budgetTable(page, 'Expenses').getByRole('rowheader')).toHaveText([
    'Living expenses',
    'Food',
    'Transportation',
    'Other living expenses',
    'Total expenses',
    'Fixed expenses',
    'Variable expenses',
  ]);
  await expect(budgetTable(page, 'Revenue').getByRole('rowheader')).toHaveText([
    'Salary',
    'Pay',
    'Base pay',
    'Total revenue',
    'Fixed revenue',
    'Variable revenue',
  ]);
  await expect(budgetTable(page, 'Summary').getByRole('rowheader')).toHaveText([
    'Total revenue',
    'Total expenses',
    'Net income',
  ]);
  await page.setViewportSize(WIDE_BELOW_SPLIT);
  const expenses = await budgetTable(page, 'Expenses').boundingBox();
  const revenue = await budgetTable(page, 'Revenue').boundingBox();
  expect(expenses?.y ?? Number.NaN).toBeLessThan(revenue?.y ?? Number.NaN);
  await expect(saveButton(page)).toHaveCount(1);
  await expect(cancelButton(page)).toHaveCount(1);
  await expect(fillButton(page)).toHaveCount(1);
});

test('totals the groups, sections and planned Net income as the User types', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);

  await amountField(page, 'Salary').fill('5000');
  await expectPlanned(page, 'Summary', { 'Total revenue': '5,000', 'Total expenses': '0', 'Net income': '5,000' });
  await amountField(page, 'Food').fill('4000');
  await amountField(page, 'Transportation').fill('3000');
  await expectPlanned(page, 'Summary', { 'Total expenses': '7,000', 'Net income': '-2,000' });
  await expectPlanned(page, 'Expenses', { 'Living expenses': '7,000', 'Total expenses': '7,000' });
  await expectPlanned(page, 'Revenue', { 'Total revenue': '5,000' });
  await amountField(page, 'Food').fill('');
  await expectPlanned(page, 'Summary', { 'Total expenses': '3,000', 'Net income': '2,000' });
  await expectPlanned(page, 'Expenses', { 'Living expenses': '3,000' });
});

test('keeps planned revenue, expense and Net income in view while the plan is scrolled', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1280, height: 500 });
  await signInWithSideIncomes(page);
  await openPlan(page, JUNE);
  await amountField(page, 'Food').fill('4000');

  await expectSummaryInViewAtTheEnd(page);
  await amountField(page, 'Side income 12').fill('9000');
  await expectPlanned(page, 'Summary', { 'Net income': '5,000' });
});

test("shows last month's actual beside each Account's amount, and none on a group row or a section total", async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_MAY, memoOf('May base'), '56000', added('Base pay')),
    spent(IN_MAY, memoOf('May market'), '12000'),
    earned(IN_MAY, memoOf('May pay'), '34000'),
    spent(IN_JUNE, memoOf('June market'), '999'),
  ]);
  await openPlan(page, JUNE);

  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Last month', '12,000');
  await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Last month', '0');
  await expectFigure(budgetTable(page, 'Revenue'), 'Salary', 'Last month', '34,000');
  await expectFigure(budgetTable(page, 'Revenue'), 'Base pay', 'Last month', '56,000');
  for (const [table, row] of [
    ['Expenses', 'Living expenses'],
    ['Expenses', 'Total expenses'],
    ['Revenue', 'Pay'],
    ['Revenue', 'Total revenue'],
  ] as const) {
    await expect(await figureCell(budgetTable(page, table), row, 'Last month'), `Last month of ${row}`).toHaveText('');
  }
});

test('saves the whole month at once, past or to come, and leaves other months as they were', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, '2019-01', { Food: '111' });
  await planBudget(page, '2031-12', { Food: '222', Salary: '333' });
  await planBudget(page, JUNE, { Food: '1000', Transportation: '2000', Salary: '3000' });

  await expectFigures(budgetTable(page, 'Summary'), [
    ['Total revenue', '3,000', '0', '3,000', '0%'],
    ['Total expenses', '3,000', '0', '3,000', '0%'],
  ]);
  await page.reload();
  await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Budget', '2,000');

  for (const [month, food] of [
    ['2019-01', '111'],
    ['2031-12', '222'],
    [MAY, '0'],
    [JULY, '0'],
  ] as const) {
    await page.goto(budgetPath(month));
    await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', food);
  }

  await openPlan(page, JUNE);
  await expectAmounts(page, { Food: 1000, Transportation: 2000, Salary: 3000, 'Other living expenses': 0 });
});

test('takes an amount left empty as 0, dropping that budget', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '1000', Transportation: '2000' });

  await planBudget(page, JUNE, { Food: '' });

  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '0');
  await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Budget', '2,000');
  await openPlan(page, JUNE);
  await expectAmounts(page, { Food: 0, Transportation: 2000 });
});

test('refuses any amount but a whole number of 0 or more, keeping what was typed and saving none of the month', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '1000' });
  await openPlan(page, JUNE);
  const address = page.url();

  for (const typed of ['-1', '1.5', 'abc']) {
    await fillAmounts(page, { Food: typed, Transportation: '500' });
    await saveButton(page).click();

    await expect
      .poll(async () => {
        const message = await validationMessage(amountField(page, 'Food'));
        return message !== '' || (await main(page).getByRole('alert').count()) > 0;
      }, typed)
      .toBe(true);
    await expect(page).toHaveURL(address);
    await expect(amountField(page, 'Food')).toHaveValue(typed);
    await expectAmounts(page, { Transportation: 500 });
  }

  await page.reload();
  await expectAmounts(page, { Food: 1000, Transportation: 0 });
});

test('says a save failed and keeps what was typed, so that saving again works', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);
  const address = page.url();
  await fillAmounts(page, { Food: '4000', Salary: '9000' });
  await abortServerActions(page, new URL(address).pathname);
  const failed = failedServerAction(page);

  await saveButton(page).click();
  await failed;

  await expect(main(page).getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(address);
  await expectAmounts(page, { Food: 4000, Salary: 9000 });

  await page.unrouteAll({ behavior: 'wait' });
  await savePlan(page, JUNE);
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

test('locks the amounts and Fill from last month while a save runs, keeping what was typed', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);
  await fillAmounts(page, { Food: '4000', Salary: '9000' });
  const saving = await holdServerActions(page, new URL(page.url()).pathname);

  await saveButton(page).click();

  await expect(amountField(page, 'Food')).toBeDisabled();
  for (const account of ['Transportation', 'Other living expenses', 'Salary']) {
    await expect(amountField(page, account)).toBeDisabled();
  }
  await expect(fillButton(page)).toBeDisabled();
  await expectAmounts(page, { Food: 4000, Salary: 9000, Transportation: 0 });

  saving.release();
  await expectView(page, JUNE);
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

test('fills the plan from the budget of last month, replacing what is typed, and saves nothing until Save', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, MAY, { Food: '100', Transportation: '200', Salary: '900' });
  await planBudget(page, JUNE, { Food: '5000', 'Other living expenses': '50' });
  await openPlan(page, JUNE);
  await amountField(page, 'Salary').fill('77');

  await fillButton(page).click();

  await expectAmounts(page, { Food: 100, Transportation: 200, 'Other living expenses': 0, Salary: 900 });
  await expectPlanned(page, 'Summary', { 'Total expenses': '300', 'Net income': '600' });

  const second = await page.context().newPage();
  await second.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(second, 'Expenses'), 'Food', 'Budget', '5,000');
  await second.close();

  await savePlan(page, JUNE);
  await expectFigures(budgetTable(page, 'Summary'), [['Total expenses', '300', '0', '300', '0%']]);
  await page.goto(budgetPath(MAY));
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '100');
});

test('gives 0 everywhere when filled from a last month with no budget', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '5000', Salary: '8000' });
  await openPlan(page, JUNE);

  await fillButton(page).click();

  await expectAmounts(page, { Food: 0, Salary: 0, Transportation: 0, 'Other living expenses': 0 });
  await expectPlanned(page, 'Summary', { 'Total revenue': '0', 'Total expenses': '0', 'Net income': '0' });
});

test('offers no filling from last month and shows no last month figure in the first month the calendar allows', async ({ page }) => {
  await signIn(page, { accountsStartOn: '0001-01-01' });
  await openPlan(page, '0001-02');
  await expect(amountField(page, 'Food')).toBeVisible();
  await expect(fillButton(page)).toBeVisible();
  await expect(lastMonthHeads(page)).toHaveCount(2);

  await openPlan(page, '0001-01');

  await expect(amountField(page, 'Food')).toBeVisible();
  await expect(fillButton(page)).toHaveCount(0);
  await expect(lastMonthHeads(page)).toHaveCount(0);
  await expect(budgetRow(page, 'Expenses', 'Food')).toHaveText('Food');
});

test('keeps planned revenue, expense and Net income in view while the plan is scrolled on a phone', async ({ page }) => {
  test.slow();
  await signInWithSideIncomes(page);
  await page.setViewportSize({ width: PHONE.width, height: 500 });
  await openPlan(page, JUNE);
  await amountField(page, 'Food').fill('4000');

  await expectSummaryInViewAtTheEnd(page);
});

test('returns to the month planned on Cancel', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JULY);

  await cancelButton(page).click();

  await expectView(page, JULY);
});
