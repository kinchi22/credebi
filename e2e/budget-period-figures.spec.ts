import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN, editAccount, showSettings } from './accounts';
import {
  barLengths,
  budgetPath,
  budgetRow,
  budgetTable,
  expectBudgetPeriod,
  expectBudgetTable,
  withAllVariableParts,
  expectFigures,
  expectNotPast,
  fillBehind,
  main,
  NO_PERCENTAGE,
  planBudget,
  shownFigure,
  signInForBudget,
  type BudgetRow,
} from './budget';
import { shownDay } from './day-input';
import { added, memoOf, postEntries } from './entries';
import { accountField, fromField, resultFor, toField } from './entry-search';
import { earned, expectStatement, spent, statementTable } from './income-statement';
import { accountLink, collapseGroup, groupControl, reloadUntilExpanded } from './report-tables';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, queryOf, rangePath, UUID_V7 } from './routes';

const PERIOD = budgetPath('2025-10', '2025-12');

const PERIOD_STATEMENT = rangePath(INCOME_STATEMENT_PATH, '2025-10-01', '2025-12-31');

type Tables = {
  readonly summary: readonly BudgetRow[];
  readonly expenses: readonly BudgetRow[];
  readonly revenue: readonly BudgetRow[];
};

const MONTHS: readonly (readonly [month: string, Tables])[] = [
  [
    '2025-10',
    {
      summary: [
        ['Total revenue', '1,200', '900', '300', '75%'],
        ['Total expenses', '200', '200', '0', '100%'],
        ['Net income', '1,000', '700', '300', '70%'],
      ],
      expenses: [
        ['Living expenses', '200', '200', '0', '100%'],
        ['Food', '100', '150', '50', '150%'],
        ['Transportation', '100', '50', '50', '50%'],
        ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
      ],
      revenue: [['Salary', '1,200', '900', '300', '75%']],
    },
  ],
  [
    '2025-11',
    {
      summary: [
        ['Total revenue', '1,200', '0', '1,200', '0%'],
        ['Total expenses', '200', '60', '140', '30%'],
        ['Net income', '1,000', '-60', '1,060', '-6%'],
      ],
      expenses: [
        ['Living expenses', '200', '60', '140', '30%'],
        ['Food', '200', '60', '140', '30%'],
        ['Transportation', '0', '0', '0', NO_PERCENTAGE],
        ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
      ],
      revenue: [['Salary', '1,200', '0', '1,200', '0%']],
    },
  ],
  [
    '2025-12',
    {
      summary: [
        ['Total revenue', '1,200', '1,800', '600', '150%'],
        ['Total expenses', '100', '250', '150', '250%'],
        ['Net income', '1,100', '1,550', '450', '141%'],
      ],
      expenses: [
        ['Living expenses', '100', '250', '150', '250%'],
        ['Food', '0', '0', '0', NO_PERCENTAGE],
        ['Transportation', '100', '250', '150', '250%'],
        ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
      ],
      revenue: [['Salary', '1,200', '1,800', '600', '150%']],
    },
  ],
];

const SUMMED: Tables = {
  summary: [
    ['Total revenue', '3,600', '2,700', '900', '75%'],
    ['Total expenses', '500', '510', '10', '102%'],
    ['Net income', '3,100', '2,190', '910', '71%'],
  ],
  expenses: [
    ['Living expenses', '500', '510', '10', '102%'],
    ['Food', '300', '210', '90', '70%'],
    ['Transportation', '200', '300', '100', '150%'],
    ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
  ],
  revenue: [['Salary', '3,600', '2,700', '900', '75%']],
};

async function expectTables(page: Page, { summary, expenses, revenue }: Tables): Promise<void> {
  await expectBudgetTable(page, 'Summary', withAllVariableParts(summary));
  await expectBudgetTable(page, 'Expenses', expenses);
  await expectBudgetTable(page, 'Revenue', revenue);
}

type Memos = Readonly<Record<'before' | 'first' | 'last' | 'after', string>>;

async function signInWithQuarter(page: Page): Promise<Memos> {
  const memos: Memos = {
    before: memoOf('Before'),
    first: memoOf('First'),
    last: memoOf('Last'),
    after: memoOf('After'),
  };
  await signInForBudget(page);
  await postEntries(page, [
    spent('2025-09-30', memos.before, '999'),
    spent('2025-10-01', memos.first, '150'),
    spent('2025-10-15', memoOf('Bus'), '50', 'Transportation'),
    earned('2025-10-10', memoOf('Pay'), '900'),
    spent('2025-11-15', memoOf('Market'), '60'),
    earned('2025-12-10', memoOf('Bonus'), '1800'),
    spent('2025-12-31', memos.last, '250', 'Transportation'),
    spent('2026-01-01', memos.after, '888'),
  ]);
  await planBudget(page, '2025-10', { Food: '100', Transportation: '100', Salary: '1200' });
  await planBudget(page, '2025-11', { Food: '200', Salary: '1200' });
  await planBudget(page, '2025-12', { Transportation: '100', Salary: '1200' });
  return memos;
}

test('shows every Account, Account group and total over a period as the sum of its months shown one by one', async ({ page }) => {
  test.slow();
  await signInWithQuarter(page);

  for (const [month, tables] of MONTHS) {
    await page.goto(budgetPath(month));
    await expectBudgetPeriod(page, month);
    await expectTables(page, tables);
  }

  await page.goto(PERIOD);
  await expectBudgetPeriod(page, '2025-10', '2025-12');
  await expectTables(page, SUMMED);
});

test('shows as actuals what the Income statement shows from the first day of From month to the last day of To month', async ({ page }) => {
  test.slow();
  await signInWithQuarter(page);

  await page.goto(PERIOD_STATEMENT);
  await expectStatement(page, {
    revenue: [['Salary', '2,700']],
    totalRevenue: '2,700',
    expenses: [
      ['Living expenses', '510'],
      ['Food', '210'],
      ['Transportation', '300'],
      ['Other living expenses', '0'],
    ],
    totalExpense: '510',
    netIncome: '2,190',
  });

  await page.goto(PERIOD);
  await expectTables(page, SUMMED);
});

test('draws the bars and the past-Budget look from the summed figures', async ({ page }) => {
  test.slow();
  await signInWithQuarter(page);
  await page.goto(PERIOD);
  await expectTables(page, SUMMED);

  await expectNotPast(page, [['Expenses', 'Food', '90', '70%', TYPE_COLOUR.Expenses]]);
  const past = await shownFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Percentage', '150%');
  expect(await fillBehind(past)).toBe(TYPE_COLOUR.Expenses);
  const food = await barLengths(budgetRow(page, 'Expenses', 'Food'));
  expect(food.actual / food.budget).toBeCloseTo(0.7, 1);
});

test('adds nothing to the Budget for a month without one, keeping its actual, and adds the Budget of a month to come', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [spent('2031-06-10', memoOf('Ahead'), '120')]);
  await planBudget(page, '2031-05', { Food: '500' });
  await planBudget(page, '2031-07', { Food: '700' });

  await page.goto(budgetPath('2031-05', '2031-07'));

  await expectBudgetPeriod(page, '2031-05', '2031-07');
  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '1,200', '120', '1,080', '10%']]);
  await expectFigures(budgetTable(page, 'Summary'), [['Total expenses', '1,200', '120', '1,080', '10%']]);
  await expect(main(page).getByRole('alert')).toHaveCount(0);
});

test('counts an Account ended or started within the period only for the months its Active period overlaps, even where an amount is stored', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  for (const name of ['Pet care', 'Gym']) {
    await addAccount(page, 'Expenses', { name, activeFrom: BOOKS_OPEN });
  }
  for (const month of ['2025-10', '2025-11', '2025-12']) {
    await planBudget(page, month, { 'Pet care': '100', Gym: '100' });
  }
  await postEntries(page, [
    spent('2025-10-10', memoOf('Vet'), '70', added('Pet care')),
    spent('2025-11-15', memoOf('Food for the cat'), '50', added('Pet care')),
    spent('2025-11-20', memoOf('Pass'), '40', added('Gym')),
  ]);
  await showSettings(page);
  await editAccount(page, 'Expenses', 'Pet care', { activeUntil: '2025-11-15' });
  await editAccount(page, 'Expenses', 'Gym', { activeFrom: '2025-11-15' });

  await page.goto(PERIOD);
  await expectFigures(budgetTable(page, 'Expenses'), [
    ['Pet care', '200', '120', '80', '60%'],
    ['Gym', '200', '40', '160', '20%'],
  ]);
  await expectFigures(budgetTable(page, 'Summary'), [['Total expenses', '400', '160', '240', '40%']]);

  await page.goto(budgetPath('2025-12', '2026-02'));
  await expectBudgetPeriod(page, '2025-12', '2026-02');
  await expectFigures(budgetTable(page, 'Expenses'), [['Gym', '100', '0', '100', '0%']]);
  await expectFigures(budgetTable(page, 'Summary'), [['Total expenses', '100', '0', '100', '0%']]);
  await expect(budgetRow(page, 'Expenses', 'Pet care')).toHaveCount(0);
});

test('shows the Accounts, order and Account groups the Income statement shows for the period', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  for (const [name, activeFrom, activeUntil] of [
    ['Ended before', BOOKS_OPEN, '2025-09-30'],
    ['Ends on the first', BOOKS_OPEN, '2025-10-01'],
    ['Within', '2025-11-10', '2025-11-20'],
    ['Starts on the last', '2025-12-31', undefined],
    ['Starts after', '2026-01-01', undefined],
  ] as const) {
    await addAccount(page, 'Expenses', { name, activeFrom, ...(activeUntil === undefined ? {} : { activeUntil }) });
  }

  await page.goto(PERIOD_STATEMENT);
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
    'Ends on the first',
    'Within',
    'Starts on the last',
  ]);

  await page.goto(PERIOD);
  await expectBudgetPeriod(page, '2025-10', '2025-12');
  await expect(budgetTable(page, 'Expenses').getByRole('rowheader')).toHaveText(expenses);
  await expect(budgetTable(page, 'Revenue').getByRole('rowheader')).toHaveText(revenue);
});

test("opens an Account's Entry search from the period's first day to its last", async ({ page }) => {
  test.slow();
  const memos = await signInWithQuarter(page);
  await page.goto(PERIOD);
  await expectBudgetPeriod(page, '2025-10', '2025-12');

  await accountLink(page, 'Expenses', 'Food').click();

  await expect(page).toHaveURL((url) => url.pathname === ENTRY_SEARCH_PATH);
  expect(Object.fromEntries(queryOf(page))).toMatchObject({ from: '2025-10-01', to: '2025-12-31' });
  expect(queryOf(page).get('account') ?? '').toMatch(UUID_V7);
  await expect(accountField(page)).toHaveValue('Food');
  await expect(fromField(page)).toHaveValue(shownDay('2025-10-01'));
  await expect(toField(page)).toHaveValue(shownDay('2025-12-31'));
  await expect(resultFor(page, memos.first)).toHaveCount(1);
  await expect(resultFor(page, memos.before)).toHaveCount(0);
  await expect(resultFor(page, memos.after)).toHaveCount(0);

  await page.goto(PERIOD);
  await expectBudgetPeriod(page, '2025-10', '2025-12');
  await accountLink(page, 'Expenses', 'Transportation').click();
  await expect(accountField(page)).toHaveValue('Transportation');
  await expect(resultFor(page, memos.last)).toHaveCount(1);

  await page.goto(budgetPath('2028-01', '2028-02'));
  await expectBudgetPeriod(page, '2028-01', '2028-02');
  await accountLink(page, 'Expenses', 'Food').click();
  await expect(page).toHaveURL((url) => url.pathname === ENTRY_SEARCH_PATH);
  expect(Object.fromEntries(queryOf(page))).toMatchObject({ from: '2028-01-01', to: '2028-02-29' });
});

test('keeps an Account group collapsed whatever the period, on the Budget page and the Income statement alike', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: `Base ${randomUUID().slice(0, 8)}`, group: 'Pay', activeFrom: BOOKS_OPEN });
  await planBudget(page, '2025-10', { Food: '1000' });
  await planBudget(page, '2025-11', { Food: '2000' });
  const living = () => groupControl(budgetTable(page, 'Expenses'), 'Living expenses');

  await page.goto(PERIOD);
  await expectBudgetPeriod(page, '2025-10', '2025-12');
  await collapseGroup(budgetTable(page, 'Expenses'), 'Living expenses');
  await expect(budgetTable(page, 'Expenses').getByRole('rowheader')).toHaveText(['Living expenses']);
  await expectFigures(budgetTable(page, 'Expenses'), [['Living expenses', '3,000', '0', '3,000', '0%']]);
  await reloadUntilExpanded(page, living(), false);

  for (const [from, to] of [
    ['2025-10', '2025-10'],
    ['2024-01', '2026-12'],
  ] as const) {
    await page.goto(budgetPath(from, to));
    await expectBudgetPeriod(page, from, to);
    await expect(living()).toHaveAttribute('aria-expanded', 'false');
  }

  await page.goto(PERIOD_STATEMENT);
  await expect(groupControl(statementTable(page, 'Expenses'), 'Living expenses')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await collapseGroup(statementTable(page, 'Revenue'), 'Pay');
  await reloadUntilExpanded(page, groupControl(statementTable(page, 'Revenue'), 'Pay'), false);

  await page.goto(PERIOD);
  await expect(groupControl(budgetTable(page, 'Revenue'), 'Pay')).toHaveAttribute('aria-expanded', 'false');
});
