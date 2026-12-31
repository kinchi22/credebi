import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN, editAccount, showSettings } from './accounts';
import {
  budgetPath,
  budgetRow,
  budgetTable,
  expectBudgetTable,
  withAllVariableParts,
  expectFigures,
  IN_JUNE,
  JUNE,
  NO_PERCENTAGE,
  planBudget,
  signInForBudget,
  type BudgetRow,
} from './budget';
import { dated } from './assets-and-liabilities';
import { trendRangePath } from './assets-and-liabilities-trend';
import { incomeTrendPath } from './income-statement-trend';
import { fixToday } from './date-presets';
import { shownDay } from './day-input';
import {
  deleteListed,
  entryOn,
  listedEntry,
  memoOf,
  openEditEntry,
  postEntries,
  saveEdit,
} from './entries';
import { accountField, fromField, resultFor, toField } from './entry-search';
import { earned, expectStatement, spent, statementTable } from './income-statement';
import { accountLink, collapseGroup, groupControl, reloadUntilExpanded, reportTables } from './report-tables';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, queryOf, UUID_V7, rangePath } from './routes';

const JUNE_STATEMENT = rangePath(INCOME_STATEMENT_PATH, '2026-06-01', '2026-06-30');

async function signInWithPlan(page: Page): Promise<void> {
  await signInForBudget(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Market'), '310000'),
    spent(IN_JUNE, memoOf('Bus'), '100000', 'Transportation'),
    earned(IN_JUNE, memoOf('Pay'), '3200000'),
  ]);
  await planBudget(page, JUNE, {
    Food: '350000',
    Transportation: '80000',
    Salary: '3000000',
  });
}

test('shows the budget, actual, difference and percentage of each Account, Account group and summary row, with no total row under expense or revenue', async ({ page }) => {
  test.slow();
  await signInWithPlan(page);

  await expectBudgetTable(page, 'Summary', withAllVariableParts([
    ['Total revenue', '3,000,000', '3,200,000', '200,000', '107%'],
    ['Total expenses', '430,000', '410,000', '20,000', '95%'],
    ['Net income', '2,570,000', '2,790,000', '220,000', '109%'],
  ]));
  await expectBudgetTable(page, 'Expenses', [
    ['Living expenses', '430,000', '410,000', '20,000', '95%'],
    ['Food', '350,000', '310,000', '40,000', '89%'],
    ['Transportation', '80,000', '100,000', '20,000', '125%'],
    ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
  ]);
  await expectBudgetTable(page, 'Revenue', [['Salary', '3,000,000', '3,200,000', '200,000', '107%']]);
});

test('counts an Account and a month with no budget as a budget of 0, with a dash for the percentage', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [spent(IN_JUNE, memoOf('Unplanned'), '12000')]);
  await page.goto(budgetPath(JUNE));

  await expectBudgetTable(page, 'Summary', withAllVariableParts([
    ['Total revenue', '0', '0', '0', NO_PERCENTAGE],
    ['Total expenses', '0', '12,000', '12,000', NO_PERCENTAGE],
    ['Net income', '0', '-12,000', '12,000', NO_PERCENTAGE],
  ]));
  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '0', '12,000', '12,000', NO_PERCENTAGE]]);
});

test('shows the Accounts, order and Account groups the Income statement shows for the month', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addGroup(page, 'Expenses', { name: 'Empty' });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Ended before', activeFrom: BOOKS_OPEN, activeUntil: '2026-05-31' });
  await addAccount(page, 'Expenses', { name: 'Ends on the first', activeFrom: BOOKS_OPEN, activeUntil: '2026-06-01' });
  await addAccount(page, 'Expenses', { name: 'Starts on the last', activeFrom: '2026-06-30' });
  await addAccount(page, 'Expenses', { name: 'Starts after', activeFrom: '2026-07-01' });

  await page.goto(JUNE_STATEMENT);
  await expect(statementTable(page, 'Expenses').getByRole('rowheader').last()).toHaveText('Variable expenses');
  const namesOfStatement = async (name: 'Expenses' | 'Revenue'): Promise<string[]> =>
    (await statementTable(page, name).getByRole('rowheader').allTextContents()).slice(0, -3);
  const expenses = await namesOfStatement('Expenses');
  const revenue = await namesOfStatement('Revenue');
  expect(expenses).toEqual([
    'Living expenses',
    'Food',
    'Transportation',
    'Other living expenses',
    'Rent',
    'Ends on the first',
    'Starts on the last',
  ]);

  await page.goto(budgetPath(JUNE));
  await expect(budgetTable(page, 'Expenses').getByRole('rowheader')).toHaveText(expenses);
  await expect(budgetTable(page, 'Revenue').getByRole('rowheader')).toHaveText(revenue);
});

test('shows a past month under the Account group an Account has moved to', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Expenses', { name: 'Housing' });
  await planBudget(page, JUNE, { Food: '1000' });

  await showSettings(page);
  await editAccount(page, 'Expenses', 'Food', { group: 'Housing' });
  await page.goto(budgetPath(JUNE));

  await expectFigures(budgetTable(page, 'Expenses'), [
    ['Living expenses', '0', '0', '0', NO_PERCENTAGE],
    ['Housing', '1,000', '0', '1,000', '0%'],
    ['Food', '1,000', '0', '1,000', '0%'],
  ]);
});

const livingRows = (food: string, total: string): readonly BudgetRow[] => [
  ['Living expenses', '1,000', total, '0', '100%'],
  ['Food', '1,000', food, '0', '100%'],
];

test('agrees with the Income statement after a refund, an Entry dated later in the month, a correction and a deletion', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await fixToday(page, '2026-06-10');
  const corrected = memoOf('Corrected');
  const deleted = memoOf('Deleted');
  await postEntries(page, [
    spent('2026-06-30', memoOf('Later'), '1000'),
    spent(IN_JUNE, corrected, '2000'),
    spent(IN_JUNE, deleted, '4000'),
  ]);
  await planBudget(page, JUNE, { Food: '1000' });
  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '1,000', '7,000', '6,000', '700%']]);

  await page.goto('/entries');
  await deleteListed(listedEntry(page, deleted));
  await expect(listedEntry(page, deleted)).toHaveCount(0);
  const dialog = await openEditEntry(listedEntry(page, corrected));
  await dialog.getByLabel('Amount').fill('3000');
  await saveEdit(dialog);
  await page.goto(budgetPath(JUNE));
  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '1,000', '4,000', '3,000', '400%']]);

  await postEntries(page, [entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Food', '3000')]);
  await page.goto(budgetPath(JUNE));
  await expectFigures(budgetTable(page, 'Expenses'), livingRows('1,000', '1,000'));

  await page.goto(JUNE_STATEMENT);
  await expectStatement(page, {
    revenue: [['Salary', '0']],
    totalRevenue: '0',
    expenses: [
      ['Living expenses', '1,000'],
      ['Food', '1,000'],
      ['Transportation', '0'],
      ['Other living expenses', '0'],
    ],
    totalExpense: '1,000',
    netIncome: '-1,000',
  });
});

test('leaves a transfer between assets and a card repayment out of the actuals, counting the card purchase', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [
    entryOn(IN_JUNE, memoOf('Card purchase'), 'Food', 'Credit card payable', '5000'),
    entryOn(IN_JUNE, memoOf('Card repayment'), 'Credit card payable', 'Cash', '5000'),
    entryOn(IN_JUNE, memoOf('Transfer'), 'Bank deposits', 'Cash', '70000'),
  ]);
  await page.goto(budgetPath(JUNE));

  await expectFigures(budgetTable(page, 'Summary'), [
    ['Total revenue', '0', '0', '0', NO_PERCENTAGE],
    ['Total expenses', '0', '5,000', '5,000', NO_PERCENTAGE],
    ['Net income', '0', '-5,000', '5,000', NO_PERCENTAGE],
  ]);
});

test('lets a refund take an actual below zero, with a negative percentage, in the row, its group and the summary', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Food', '20000')]);
  await planBudget(page, JUNE, { Food: '50000' });

  await expectFigures(budgetTable(page, 'Expenses'), [
    ['Living expenses', '50,000', '-20,000', '70,000', '-40%'],
    ['Food', '50,000', '-20,000', '70,000', '-40%'],
  ]);
  await expectFigures(budgetTable(page, 'Summary'), [
    ['Total expenses', '50,000', '-20,000', '70,000', '-40%'],
    ['Net income', '-50,000', '20,000', '70,000', NO_PERCENTAGE],
  ]);
});

test('shows a budget exactly met as 100% with no difference, for expense, revenue and Net income', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [
    earned(IN_JUNE, memoOf('Pay'), '5000'),
    spent(IN_JUNE, memoOf('Market'), '2000'),
  ]);
  await planBudget(page, JUNE, { Salary: '5000', Food: '2000' });

  await expectFigures(budgetTable(page, 'Summary'), [
    ['Total revenue', '5,000', '5,000', '0', '100%'],
    ['Total expenses', '2,000', '2,000', '0', '100%'],
    ['Net income', '3,000', '3,000', '0', '100%'],
  ]);
});

test('shows a dash for the percentage of a Net income planned at exactly 0 or at a loss', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [earned(IN_JUNE, memoOf('Pay'), '9000')]);
  await planBudget(page, JUNE, { Salary: '4000', Food: '4000' });
  await expectFigures(budgetTable(page, 'Summary'), [['Net income', '0', '9,000', '9,000', NO_PERCENTAGE]]);

  await planBudget(page, JUNE, { Salary: '1000' });
  await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-3,000', '9,000', '12,000', NO_PERCENTAGE]]);
});

test("opens an Account's Entries for the month from its name, and links no group or summary row", async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  const june = memoOf('June market');
  const other = memoOf('June bus');
  const july = memoOf('July market');
  await postEntries(page, [
    spent('2026-06-30', june, '1000'),
    spent(IN_JUNE, other, '2000', 'Transportation'),
    spent('2026-07-01', july, '4000'),
  ]);
  await page.goto(budgetPath(JUNE));

  await expect(budgetRow(page, 'Expenses', 'Living expenses').getByRole('link')).toHaveCount(0);
  await expect(budgetTable(page, 'Summary').getByRole('link')).toHaveCount(0);
  await accountLink(page, 'Expenses', 'Food').click();

  await expect(page).toHaveURL((url) => url.pathname === ENTRY_SEARCH_PATH);
  expect(Object.fromEntries(queryOf(page))).toMatchObject({ from: '2026-06-01', to: '2026-06-30' });
  expect(queryOf(page).get('account') ?? '').toMatch(UUID_V7);
  await expect(accountField(page)).toHaveValue('Food');
  await expect(fromField(page)).toHaveValue(shownDay('2026-06-01'));
  await expect(toField(page)).toHaveValue(shownDay('2026-06-30'));
  await expect(resultFor(page, june)).toHaveCount(1);
  await expect(resultFor(page, other)).toHaveCount(0);
  await expect(resultFor(page, july)).toHaveCount(0);
});

test('keeps an Account group collapsed on either of the Budget page and the Income statement collapsed on the other', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: `Base ${randomUUID().slice(0, 8)}`, group: 'Pay', activeFrom: BOOKS_OPEN });
  await planBudget(page, JUNE, { Food: '1000' });
  const living = () => groupControl(budgetTable(page, 'Expenses'), 'Living expenses');
  const pay = () => groupControl(statementTable(page, 'Revenue'), 'Pay');

  await expect(living()).toHaveAttribute('aria-expanded', 'true');
  await collapseGroup(budgetTable(page, 'Expenses'), 'Living expenses');
  await expect(budgetTable(page, 'Expenses').getByRole('rowheader')).toHaveText(['Living expenses']);
  await expectFigures(budgetTable(page, 'Expenses'), [['Living expenses', '1,000', '0', '1,000', '0%']]);
  await reloadUntilExpanded(page, living(), false);

  await page.goto(JUNE_STATEMENT);
  await expect(groupControl(statementTable(page, 'Expenses'), 'Living expenses')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await collapseGroup(statementTable(page, 'Revenue'), 'Pay');
  await reloadUntilExpanded(page, pay(), false);

  await page.goto(budgetPath(JUNE));
  await expect(groupControl(budgetTable(page, 'Revenue'), 'Pay')).toHaveAttribute('aria-expanded', 'false');
  await living().click();
  await expect(living()).toHaveAttribute('aria-expanded', 'true');
  await reloadUntilExpanded(page, living(), true);
  await page.goto(JUNE_STATEMENT);
  await expect(groupControl(statementTable(page, 'Expenses'), 'Living expenses')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
});

test('leaves every report and Entry as it was when a budget is saved', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  const memo = memoOf('Kept');
  await postEntries(page, [spent(IN_JUNE, memo, '1000')]);
  const reports = [
    JUNE_STATEMENT,
    dated('2026-06-30'),
    trendRangePath('2026-05', '2026-07'),
    incomeTrendPath('2026-05', '2026-07'),
  ];
  const figuresOf = async (path: string): Promise<string> => {
    await page.goto(path);
    await expect(reportTables(page).first()).toBeAttached();
    return (await reportTables(page).allTextContents()).join('|');
  };
  const before: string[] = [];
  for (const report of reports) before.push(await figuresOf(report));

  await planBudget(page, JUNE, { Food: '50000', Salary: '70000' });

  for (const [index, report] of reports.entries()) {
    expect(await figuresOf(report), report).toBe(before[index]);
  }
  await page.goto('/entries');
  await expect(listedEntry(page, memo)).toHaveCount(1);
  await expect(page.getByTestId('entry')).toHaveCount(1);
});
