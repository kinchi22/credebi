import { expect, test, type Page } from '@playwright/test';
import { boxOf, type Box } from './accounts';
import {
  budgetBar,
  budgetPath,
  budgetRow,
  budgetTable,
  expectFigures,
  figureCell,
  IN_MAY,
  JULY,
  JUNE,
  IN_JUNE,
  MAY,
  planBudget,
  rightEdge,
  showBudgetPeriod,
  shownFigure,
  signInForBudget,
  withAllVariableParts,
  NO_PERCENTAGE,
  type BudgetRow,
  type BudgetTableName,
} from './budget';
import { memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { collapseGroup, groupControl, reloadUntilExpanded } from './report-tables';
import { fontsSettled, textBox } from './shares';
import { expectNoSidewaysScroll, PHONE, TABLET_PORTRAIT, WIDE } from './viewport';

const TOLERANCE = 1;

const FROM_WIDE_UP = [WIDE, TABLET_PORTRAIT] as const;

const TABLES = ['Summary', 'Expenses', 'Revenue'] as const satisfies readonly BudgetTableName[];

type Budgets = Readonly<Record<BudgetTableName, readonly (readonly [name: string, budget: string])[]>>;

type Shown = {
  readonly budgets: Budgets;
  readonly netIncomeHasBar: boolean;
};

type Columns = { readonly start: number; readonly end: number; readonly budgetEnd: number };

const summaryBudgets = (revenue: string, expense: string, net: string): Budgets['Summary'] => [
  ['Total revenue', revenue],
  ['Fixed revenue', '0'],
  ['Variable revenue', revenue],
  ['Total expenses', expense],
  ['Fixed expenses', '0'],
  ['Variable expenses', expense],
  ['Net income', net],
];

const expenseBudgets = (
  group: string,
  food: string,
  transportation: string,
): Budgets['Expenses'] => [
  ['Living expenses', group],
  ['Food', food],
  ['Transportation', transportation],
  ['Other living expenses', '0'],
];

const LARGE_REVENUE: Shown = {
  budgets: {
    Summary: summaryBudgets('1,312,739', '0', '1,312,739'),
    Expenses: expenseBudgets('0', '0', '0'),
    Revenue: [['Salary', '1,312,739']],
  },
  netIncomeHasBar: true,
};

const LARGE_EXPENSE: Shown = {
  budgets: {
    Summary: summaryBudgets('100', '987,654,321', '-987,654,221'),
    Expenses: expenseBudgets('987,654,321', '987,654,321', '0'),
    Revenue: [['Salary', '100']],
  },
  netIncomeHasBar: false,
};

const barsOf = ({ budgets, netIncomeHasBar }: Shown, table: BudgetTableName): number =>
  budgets[table].length - (table === 'Summary' && !netIncomeHasBar ? 1 : 0);

function expectOneEdge(edges: readonly number[], what: string): number {
  expect(Math.max(...edges) - Math.min(...edges), what).toBeLessThanOrEqual(TOLERANCE);
  return Math.min(...edges);
}

async function barBoxes(page: Page, shown: Shown): Promise<readonly Box[]> {
  const boxes = await Promise.all(
    TABLES.map(async (table) => {
      const bars = budgetBar(budgetTable(page, table));
      await expect(bars, `the bars of ${table}`).toHaveCount(barsOf(shown, table));
      return Promise.all((await bars.all()).map((bar) => boxOf(bar, `a bar of ${table}`)));
    }),
  );
  return boxes.flat();
}

async function budgetEnds(page: Page, { budgets }: Shown): Promise<readonly number[]> {
  return Promise.all(
    TABLES.flatMap((table) =>
      budgets[table].map(async ([name, budget]) => {
        const figure = await shownFigure(budgetTable(page, table), name, 'Budget', budget);
        await expect(figure, `the Budget of ${name}`).toBeVisible();
        return rightEdge(await boxOf(figure, `the Budget of ${name}`));
      }),
    ),
  );
}

async function expectSharedColumns(page: Page, shown: Shown): Promise<Columns> {
  const budgetEnd = expectOneEdge(await budgetEnds(page, shown), 'the Budgets end at one right edge');
  const boxes = await barBoxes(page, shown);
  return {
    start: expectOneEdge(boxes.map((box) => box.x), "the bars' columns start at one position"),
    end: expectOneEdge(boxes.map(rightEdge), "the bars' columns end at one position"),
    budgetEnd,
  };
}

function expectUnmoved(now: Columns, before: Columns, when: string): void {
  for (const edge of ['start', 'end', 'budgetEnd'] as const) {
    expect(Math.abs(now[edge] - before[edge]), `the ${edge} of the columns ${when}`).toBeLessThanOrEqual(TOLERANCE);
  }
}

async function planTwoPeriods(page: Page): Promise<void> {
  await signInForBudget(page);
  await postEntries(page, [spent(IN_JUNE, memoOf('Market'), '700'), earned(IN_JUNE, memoOf('Pay'), '900000')]);
  await planBudget(page, MAY, { Food: '987654321', Salary: '100' });
  await planBudget(page, JUNE, { Salary: '1312739' });
}

test('starts and ends the bars of Summary, Expenses and Revenue at one position, the Budgets right-aligned to one edge', async ({ page }) => {
  test.slow();
  await planTwoPeriods(page);

  for (const viewport of FROM_WIDE_UP) {
    await page.setViewportSize(viewport);
    await page.goto(budgetPath(JUNE));
    await expectSharedColumns(page, LARGE_REVENUE);
  }
});

test('keeps the three tables aligned in each period shown, whichever table has the longest amounts', async ({ page }) => {
  test.slow();
  await planTwoPeriods(page);

  await page.setViewportSize(WIDE);
  await page.goto(budgetPath(JUNE));
  await expectSharedColumns(page, LARGE_REVENUE);

  await showBudgetPeriod(page, MAY);
  await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '100', '0', '100', '0%']]);
  await expectSharedColumns(page, LARGE_EXPENSE);

  await showBudgetPeriod(page, JUNE);
  await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '1,312,739', '900,000', '412,739', '69%']]);
  await expectSharedColumns(page, LARGE_REVENUE);
});

const COLLAPSIBLE: Shown = {
  budgets: {
    Summary: summaryBudgets('3,000,000', '1,000,001', '1,999,999'),
    Expenses: expenseBudgets('1,000,001', '1,000,000', '1'),
    Revenue: [['Salary', '3,000,000']],
  },
  netIncomeHasBar: true,
};

const COLLAPSED: Shown = {
  ...COLLAPSIBLE,
  budgets: { ...COLLAPSIBLE.budgets, Expenses: [['Living expenses', '1,000,001']] },
};

test('moves no bar column when an Account group whose Accounts have the longest figures is collapsed or expanded', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [spent(IN_JUNE, memoOf('Fare'), '1000000', 'Transportation')]);
  await planBudget(page, JUNE, { Food: '1000000', Transportation: '1', Salary: '3000000' });
  const expenses = budgetTable(page, 'Expenses');
  const control = groupControl(expenses, 'Living expenses');

  for (const viewport of FROM_WIDE_UP) {
    await page.setViewportSize(viewport);
    await page.goto(budgetPath(JUNE));
    const expanded = await expectSharedColumns(page, COLLAPSIBLE);

    await collapseGroup(expenses, 'Living expenses');
    await expect(budgetRow(page, 'Expenses', 'Transportation')).toBeHidden();
    expectUnmoved(await expectSharedColumns(page, COLLAPSED), expanded, 'on collapsing the group');

    await reloadUntilExpanded(page, control, false);
    expectUnmoved(await expectSharedColumns(page, COLLAPSED), expanded, 'with the group collapsed on arrival');

    await control.click();
    await expect(control).toHaveAttribute('aria-expanded', 'true');
    expectUnmoved(await expectSharedColumns(page, COLLAPSIBLE), expanded, 'on expanding the group');
    await reloadUntilExpanded(page, control, true);
  }
});

const HUGE_SUMMARY = withAllVariableParts([
  ['Total revenue', '90,000,000,000', '25,000,000,000', '65,000,000,000', '28%'],
  ['Total expenses', '800,000', '160,000', '640,000', '20%'],
  ['Net income', '89,999,200,000', '24,999,840,000', '64,999,360,000', '28%'],
]);

const HUGE_ROWS: Readonly<Record<BudgetTableName, readonly BudgetRow[]>> = {
  Summary: HUGE_SUMMARY,
  Expenses: [
    ['Living expenses', '800,000', '160,000', '640,000', '20%'],
    ['Food', '800,000', '160,000', '640,000', '20%'],
    ['Transportation', '0', '0', '0', NO_PERCENTAGE],
    ['Other living expenses', '0', '0', '0', NO_PERCENTAGE],
  ],
  Revenue: [['Salary', '90,000,000,000', '25,000,000,000', '65,000,000,000', '28%']],
};

const budgetsOf = (rows: readonly BudgetRow[]): Budgets['Summary'] =>
  rows.map(([name, budget]) => [name, budget] as const);

const HUGE: Shown = {
  budgets: {
    Summary: budgetsOf(HUGE_ROWS.Summary),
    Expenses: budgetsOf(HUGE_ROWS.Expenses),
    Revenue: budgetsOf(HUGE_ROWS.Revenue),
  },
  netIncomeHasBar: true,
};

const NAMED = [
  ['Summary', 'Total revenue'],
  ['Expenses', 'Food'],
  ['Revenue', 'Salary'],
] as const;

async function nameWidths(
  page: Page,
  named: readonly (readonly [table: BudgetTableName, name: string])[],
): Promise<readonly number[]> {
  return Promise.all(
    named.map(async ([table, name]) => {
      const heading = budgetRow(page, table, name).getByRole('rowheader');
      return (await boxOf(heading, `the name of ${name}`)).width;
    }),
  );
}

async function expectUnclipped(page: Page, table: BudgetTableName): Promise<void> {
  await fontsSettled(budgetTable(page, table));
  for (const [name] of HUGE_ROWS[table]) {
    const heading = budgetRow(page, table, name).getByRole('rowheader');
    const named = await boxOf(heading, `the name of ${name}`);
    for (const column of ['Budget', 'Actual', 'Difference', 'Percentage'] as const) {
      const what = `the ${column} of ${name} in ${table}`;
      const text = await textBox(await figureCell(budgetTable(page, table), name, column));
      expect(text.lines, `${what} is on one line`).toBe(1);
      expect(text.left, `${what} starts within its column`).toBeGreaterThanOrEqual(text.cell.left - TOLERANCE);
      expect(text.right, `${what} ends within its column`).toBeLessThanOrEqual(text.cell.right + TOLERANCE);
      if (column === 'Budget') {
        expect(text.left, `${what} is clear of its name`).toBeGreaterThanOrEqual(rightEdge(named) - TOLERANCE);
      }
    }
  }
}

test('keeps the three tables aligned at 768px when the amounts narrow the names, clipping no amount', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Market'), '160000'),
    earned(IN_JUNE, memoOf('Pay'), '25000000000'),
  ]);
  await planBudget(page, JUNE, { Food: '800000', Salary: '90000000000' });
  await page.setViewportSize(TABLET_PORTRAIT);

  await page.goto(budgetPath(JULY));
  await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '0', '0', '0', NO_PERCENTAGE]]);
  const roomy = await nameWidths(page, NAMED);

  await page.goto(budgetPath(JUNE));
  for (const table of TABLES) {
    await expectFigures(budgetTable(page, table), HUGE_ROWS[table]);
  }
  const narrowed = await nameWidths(page, NAMED);
  for (const [index, width] of narrowed.entries()) {
    expect(width, 'the long amounts narrow the names').toBeLessThan((roomy[index] ?? 0) - TOLERANCE);
  }
  await expectSharedColumns(page, HUGE);
  for (const table of TABLES) {
    await expectUnclipped(page, table);
  }
  await expectNoSidewaysScroll(page);
});

test('starts the bars of the three tables together at 390px, with no horizontal overflow', async ({ page }) => {
  test.slow();
  await planTwoPeriods(page);
  await page.setViewportSize(PHONE);
  await page.goto(budgetPath(JUNE));

  const boxes = await barBoxes(page, LARGE_REVENUE);
  expectOneEdge(boxes.map((box) => box.x), 'the bars start at one position');
  await expectNoSidewaysScroll(page);
});

const SAME_EXPENSES: readonly BudgetRow[] = [['Food', '800,000', '160,000', '640,000', '20%']];

const EXPENSE_NAMES = [
  ['Expenses', 'Living expenses'],
  ['Expenses', 'Food'],
  ['Expenses', 'Transportation'],
  ['Expenses', 'Other living expenses'],
] as const;

const REVENUE_NAMES = [['Revenue', 'Salary']] as const;

test('narrows no name in Expenses at 390px for the long difference and percentage of another table', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [
    spent(IN_MAY, memoOf('May market'), '160000'),
    spent(IN_JUNE, memoOf('June market'), '160000'),
    earned(IN_JUNE, memoOf('Pay'), '25000000000'),
  ]);
  await planBudget(page, MAY, { Food: '800000' });
  await planBudget(page, JUNE, { Food: '800000', Salary: '1' });
  await page.setViewportSize(PHONE);

  await page.goto(budgetPath(MAY));
  await expectFigures(budgetTable(page, 'Expenses'), SAME_EXPENSES);
  await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '0', '0', '0', NO_PERCENTAGE]]);
  await fontsSettled(budgetTable(page, 'Expenses'));
  const expenses = await nameWidths(page, EXPENSE_NAMES);
  const revenue = await nameWidths(page, REVENUE_NAMES);

  await page.goto(budgetPath(JUNE));
  await expectFigures(budgetTable(page, 'Expenses'), SAME_EXPENSES);
  await expectFigures(budgetTable(page, 'Revenue'), [
    ['Salary', '1', '25,000,000,000', '24,999,999,999', '2500000000000%'],
  ]);
  await fontsSettled(budgetTable(page, 'Expenses'));
  const [narrowed = Number.NaN] = await nameWidths(page, REVENUE_NAMES);
  expect(narrowed, 'the long amounts narrow the names of their own table').toBeLessThan((revenue[0] ?? 0) - TOLERANCE);
  for (const [index, width] of (await nameWidths(page, EXPENSE_NAMES)).entries()) {
    expect(Math.abs(width - (expenses[index] ?? 0)), 'the names in Expenses are as wide as before').toBeLessThanOrEqual(TOLERANCE);
  }
  await expectNoSidewaysScroll(page);
});
