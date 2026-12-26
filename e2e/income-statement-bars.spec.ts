import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN, boxOf } from './accounts';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import { REVENUE_BAR } from './budget';
import { added, entryOn, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import {
  barOf,
  barWidths,
  type BarRow,
  expectBarFillsUpToAmounts,
  expectBarOnRowLine,
  expectBarOverRowWidth,
  expectBarUnderFigures,
  expectNoBars,
  expectProportionalBars,
  expectRowsAsRead,
  expectTotalsAsRead,
} from './report-bars';
import { amountCell, collapseGroup, groupControl, reloadUntilExpanded, reportRow } from './report-tables';
import { INCOME_STATEMENT_PATH as STATEMENT } from './routes';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME, shareCell } from './shares';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

const IN_JUNE = '2026-06-15';

const JUNE = `${STATEMENT}?from=2026-06-01&to=2026-06-30`;

const REVENUE: readonly BarRow[] = [
  ['Salary', 8000],
  ['Pay', 5000],
  ['Base pay', 3000],
  ['Overtime', 2000],
];

const EXPENSES: readonly BarRow[] = [
  ['Living expenses', 800],
  ['Food', 500],
  ['Transportation', 300],
  ['Rent', 1000],
];

const TOTALS: readonly BarRow[] = [
  ['Total revenue', 13_000],
  ['Total expenses', 1800],
  ['Net income', 11_200],
];

const labelsOf = (rows: readonly BarRow[]): readonly string[] => rows.map(([label]) => label);

const rowName = (row: Locator): Locator => row.getByRole('rowheader');

async function signInWithStatement(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Overtime', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, memoOf('Salary'), '8000'),
    earned(IN_JUNE, memoOf('Base'), '3000', added('Base pay')),
    earned(IN_JUNE, memoOf('Overtime'), '2000', added('Overtime')),
    spent(IN_JUNE, memoOf('Food'), '500'),
    spent(IN_JUNE, memoOf('Bus'), '300', 'Transportation'),
    spent(IN_JUNE, memoOf('Rent'), '1000', added('Rent')),
  ]);
}

test('draws the bars of each section and of Totals from one place in proportion to their amounts, group subtotals included, the largest filling the space up to the amounts on a wide window and the whole row at 390px', async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  const sections = [
    ['Revenue', REVENUE, 'Salary', [...labelsOf(REVENUE), 'Total revenue']],
    ['Expenses', EXPENSES, 'Rent', [...labelsOf(EXPENSES), 'Other living expenses', 'Total expenses']],
    ['Totals', TOTALS, 'Total revenue', labelsOf(TOTALS)],
  ] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    for (const [name, rows, largest, labels] of sections) {
      const table = statementTable(page, name);
      await expectProportionalBars(table, rows);
      if (viewport === WIDE) await expectBarFillsUpToAmounts(table, largest, labels);
      else await expectBarOverRowWidth(reportRow(table, largest), largest);
    }
  }
});

test('draws no bar for an Account or an Account group at 0 or below, keeping its amount and Share, none on the total row of a section and none for a Net income below 0', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Tips', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    entryOn(IN_JUNE, memoOf('Returned pay'), 'Salary', 'Cash', '500'),
    earned(IN_JUNE, memoOf('Tips'), '700', added('Tips')),
    spent(IN_JUNE, memoOf('Rent'), '1000', added('Rent')),
    entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Transportation', '200'),
  ]);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    const revenue = statementTable(page, 'Revenue');
    const expenses = statementTable(page, 'Expenses');
    const totals = statementTable(page, 'Totals');
    await expectProportionalBars(revenue, [['Tips', 700]]);
    await expectProportionalBars(expenses, [['Rent', 1000]]);
    await expectProportionalBars(totals, [
      ['Total revenue', 200],
      ['Total expenses', 800],
    ]);
    await expectNoBars(revenue, ['Salary', 'Total revenue']);
    await expectNoBars(expenses, ['Living expenses', 'Food', 'Transportation', 'Total expenses']);
    await expectNoBars(totals, ['Net income']);
    await expectRowsAsRead(
      revenue,
      [
        ['Salary', '-500', '-250.0%'],
        ['Tips', '700', '350.0%'],
      ],
      ['Total revenue', '200'],
    );
    await expectRowsAsRead(
      expenses,
      [
        ['Living expenses', '-200', '-25.0%'],
        ['Food', '0', '0.0%'],
        ['Transportation', '-200', '-25.0%'],
        ['Other living expenses', '0', '0.0%'],
        ['Rent', '1,000', '125.0%'],
      ],
      ['Total expenses', '800'],
    );
  }
});

test('draws no bar for a Net income of 0', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [earned(IN_JUNE, memoOf('Pay'), '500'), spent(IN_JUNE, memoOf('Food'), '500')]);
  await page.goto(JUNE);
  const totals = statementTable(page, 'Totals');

  await expectProportionalBars(totals, [
    ['Total revenue', 500],
    ['Total expenses', 500],
  ]);
  await expectNoBars(totals, ['Net income']);
});

test('keeps the length of every bar while a group is collapsed, after a reload and once expanded again, also where an Account of a Collapsed group is the largest row of its section', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Overtime', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, memoOf('Salary'), '500'),
    earned(IN_JUNE, memoOf('Base'), '1000', added('Base pay')),
    entryOn(IN_JUNE, memoOf('Overtime back'), added('Overtime'), 'Cash', '600'),
    spent(IN_JUNE, memoOf('Food'), '1000'),
    spent(IN_JUNE, memoOf('Rent'), '500', added('Rent')),
    entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Transportation', '600'),
  ]);
  await page.goto(JUNE);
  const revenue = statementTable(page, 'Revenue');
  const expenses = statementTable(page, 'Expenses');
  await expectProportionalBars(revenue, [
    ['Salary', 500],
    ['Pay', 400],
    ['Base pay', 1000],
  ]);
  await expectProportionalBars(expenses, [
    ['Rent', 500],
    ['Living expenses', 400],
    ['Food', 1000],
  ]);
  const revenueKept = await barWidths(revenue, ['Salary', 'Pay']);
  const expensesKept = await barWidths(expenses, ['Rent', 'Living expenses']);
  const expectKept = async (): Promise<void> => {
    for (const [table, labels, kept] of [
      [revenue, ['Salary', 'Pay'], revenueKept],
      [expenses, ['Rent', 'Living expenses'], expensesKept],
    ] as const) {
      const widths = await barWidths(table, labels);
      for (const [index, width] of widths.entries()) {
        expect(width, `the bar of ${labels[index] ?? ''}`).toBeCloseTo(kept[index] ?? Number.NaN, 0);
      }
    }
  };

  await collapseGroup(revenue, 'Pay');
  await collapseGroup(expenses, 'Living expenses');
  await expectKept();

  await reloadUntilExpanded(page, groupControl(expenses, 'Living expenses'), false);
  await expect(groupControl(revenue, 'Pay')).toHaveAttribute('aria-expanded', 'false');
  await expectKept();

  await groupControl(revenue, 'Pay').click();
  await groupControl(expenses, 'Living expenses').click();
  await expect(groupControl(expenses, 'Living expenses')).toHaveAttribute('aria-expanded', 'true');
  await expectKept();
});

test("stands each bar on its row's line between the name and the amount on a wide window, and under them over the width of the row at 390px", async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  const sections = [
    ['Revenue', REVENUE],
    ['Expenses', EXPENSES],
    ['Totals', TOTALS],
  ] as const;

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    for (const [name, rows] of sections) {
      const table = statementTable(page, name);
      for (const label of labelsOf(rows)) {
        const row = reportRow(table, label);
        if (viewport === WIDE) {
          await expectBarOnRowLine(row, rowName(row), amountCell(table, label), label);
        } else {
          const figures = name === 'Totals' ? [amountCell(table, label)] : [amountCell(table, label), shareCell(table, label)];
          await expectBarUnderFigures(row, [rowName(row), ...figures], label);
        }
      }
    }
  }
});

test("fills revenue and expense bars in their type's colour and the Net income bar in the Budget page's Net income colour", async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  await page.goto(JUNE);

  for (const [name, label, colour] of [
    ['Revenue', 'Salary', REVENUE_BAR],
    ['Revenue', 'Pay', REVENUE_BAR],
    ['Revenue', 'Base pay', REVENUE_BAR],
    ['Expenses', 'Rent', TYPE_COLOUR.Expenses],
    ['Expenses', 'Living expenses', TYPE_COLOUR.Expenses],
    ['Expenses', 'Food', TYPE_COLOUR.Expenses],
    ['Totals', 'Total revenue', REVENUE_BAR],
    ['Totals', 'Total expenses', TYPE_COLOUR.Expenses],
    ['Totals', 'Net income', ACCENT_TEXT],
  ] as const) {
    await expect(barOf(reportRow(statementTable(page, name), label)), `the bar of ${label}`).toHaveCSS(
      'background-color',
      colour,
    );
  }
});

test('reads the columns, cells, rows and names of the tables with bars as without them', async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  await page.goto(JUNE);
  const revenue = statementTable(page, 'Revenue');
  const expenses = statementTable(page, 'Expenses');
  await expect(barOf(reportRow(revenue, 'Salary'))).toHaveText('');

  await expectRowsAsRead(
    revenue,
    [
      ['Salary', '8,000', '61.5%'],
      ['Pay', '5,000', '38.5%'],
      ['Base pay', '3,000', '23.1%'],
      ['Overtime', '2,000', '15.4%'],
    ],
    ['Total revenue', '13,000'],
  );
  await expectRowsAsRead(
    expenses,
    [
      ['Living expenses', '800', '44.4%'],
      ['Food', '500', '27.8%'],
      ['Transportation', '300', '16.7%'],
      ['Other living expenses', '0', '0.0%'],
      ['Rent', '1,000', '55.6%'],
    ],
    ['Total expenses', '1,800'],
  );
  await expectTotalsAsRead(statementTable(page, 'Totals'), [
    ['Total revenue', '13,000'],
    ['Total expenses', '1,800'],
    ['Net income', '11,200'],
  ]);
  for (const name of ['Salary', 'Base pay']) {
    await expect(revenue.getByRole('link', { name, exact: true })).toBeVisible();
  }
});

test('draws bars beside a long Account name and a large amount without sideways scrolling, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Long'), '125000000000', added(LONG_ACCOUNT_NAME)),
    spent(IN_JUNE, memoOf('Food'), '62500000000'),
  ]);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    const expenses = statementTable(page, 'Expenses');
    await expectProportionalBars(expenses, [
      [LONG_ACCOUNT_NAME, 125_000_000_000],
      ['Food', 62_500_000_000],
    ]);
    const row = reportRow(expenses, LONG_ACCOUNT_NAME);
    const amount = amountCell(expenses, LONG_ACCOUNT_NAME);
    if (viewport === WIDE) await expectBarOnRowLine(row, rowName(row), amount, LONG_ACCOUNT_NAME);
    else await expectBarUnderFigures(row, [rowName(row), amount], LONG_ACCOUNT_NAME);
    expect((await boxOf(barOf(row), 'the longest bar')).width, 'the longest bar is long enough to see').toBeGreaterThan(20);
    await expectNoSidewaysScroll(page);
  }
});
