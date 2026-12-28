import { expect, test, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, addGroup, BOOKS_OPEN } from './accounts';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import { REVENUE_BAR } from './budget';
import { added, entryOn, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import {
  type BarRow,
  type BarSection,
  expectBarColours,
  expectBarsHidden,
  expectBarsKeptThroughCollapse,
  expectLongNameBars,
  expectNoBars,
  expectPlacedBars,
  expectProportionalBars,
  expectRowsAsRead,
  expectScaledSections,
  expectTotalsAsRead,
  expectTrueLengthOfSmallBar,
} from './report-bars';
import { INCOME_STATEMENT_PATH as STATEMENT } from './routes';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME } from './shares';
import { PHONE, WIDE } from './viewport';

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

const sectionsOf = (page: Page): readonly BarSection[] => [
  { table: statementTable(page, 'Revenue'), rows: REVENUE, total: 'Total revenue' },
  {
    table: statementTable(page, 'Expenses'),
    rows: EXPENSES,
    withoutBar: ['Other living expenses'],
    total: 'Total expenses',
  },
  { table: statementTable(page, 'Totals'), rows: TOTALS },
];

async function signInWithAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Base pay', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Overtime', group: 'Pay', activeFrom: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
}

async function signInWithStatement(page: Page): Promise<void> {
  await signInWithAccounts(page);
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

  await expectScaledSections(page, JUNE, sectionsOf(page));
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
    await expectRowsAsRead(
      revenue,
      'Share of total revenue',
      [
        ['Salary', '-500', '-250.0%'],
        ['Tips', '700', '350.0%'],
      ],
      ['Total revenue', '200'],
      [
        ['Fixed revenue', '0', '0.0%'],
        ['Variable revenue', '200', '100.0%'],
      ],
    );
    await expectRowsAsRead(
      expenses,
      'Share of total expenses',
      [
        ['Living expenses', '-200', '-25.0%'],
        ['Food', '0', '0.0%'],
        ['Transportation', '-200', '-25.0%'],
        ['Other living expenses', '0', '0.0%'],
        ['Rent', '1,000', '125.0%'],
      ],
      ['Total expenses', '800'],
      [
        ['Fixed expenses', '0', '0.0%'],
        ['Variable expenses', '800', '100.0%'],
      ],
    );
    await expectProportionalBars(revenue, [['Tips', 700]]);
    await expectProportionalBars(expenses, [['Rent', 1000]]);
    await expectProportionalBars(totals, [
      ['Total revenue', 200],
      ['Total expenses', 800],
    ]);
    await expectNoBars(revenue, ['Salary', 'Total revenue']);
    await expectNoBars(expenses, ['Living expenses', 'Food', 'Transportation', 'Total expenses']);
    await expectNoBars(totals, ['Net income']);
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

test('draws a very small amount beside a large one no longer than its proportion', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Large'), '1000000'),
    spent(IN_JUNE, memoOf('Small'), '1', 'Transportation'),
  ]);
  const expenses = statementTable(page, 'Expenses');

  await expectTrueLengthOfSmallBar(page, JUNE, expenses, ['Food', 1_000_000], 'Transportation');
});

test('keeps the length of every bar while a group is collapsed, after a reload and once expanded again, also where an Account of a Collapsed group is the largest row of its section', async ({ page }) => {
  test.slow();
  await signInWithAccounts(page);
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

  await expectBarsKeptThroughCollapse(page, [
    { table: revenue, shown: ['Salary', 'Pay'], group: { name: 'Pay', accounts: ['Base pay'] } },
    { table: expenses, shown: ['Rent', 'Living expenses'], group: { name: 'Living expenses', accounts: ['Food'] } },
    { table: statementTable(page, 'Totals'), shown: ['Total revenue', 'Total expenses'] },
  ]);
});

test("stands each bar on its row's line between the name and the amount on a wide window, and under them over the width of the row at 390px", async ({ page }) => {
  test.slow();
  await signInWithStatement(page);

  await expectPlacedBars(page, JUNE, sectionsOf(page));
});

test("fills revenue and expense bars in their type's colour and the Net income bar in the Budget page's Net income colour", async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  const revenue = statementTable(page, 'Revenue');
  const expenses = statementTable(page, 'Expenses');
  const totals = statementTable(page, 'Totals');

  await expectBarColours(page, JUNE, [
    [revenue, 'Salary', REVENUE_BAR],
    [revenue, 'Pay', REVENUE_BAR],
    [revenue, 'Base pay', REVENUE_BAR],
    [expenses, 'Rent', TYPE_COLOUR.Expenses],
    [expenses, 'Living expenses', TYPE_COLOUR.Expenses],
    [expenses, 'Food', TYPE_COLOUR.Expenses],
    [totals, 'Total revenue', REVENUE_BAR],
    [totals, 'Total expenses', TYPE_COLOUR.Expenses],
    [totals, 'Net income', ACCENT_TEXT],
  ]);
});

test('reads the columns, cells, rows and names of the tables with bars as without them', async ({ page }) => {
  test.slow();
  await signInWithStatement(page);
  await page.goto(JUNE);
  const revenue = statementTable(page, 'Revenue');

  await expectRowsAsRead(
    revenue,
    'Share of total revenue',
    [
      ['Salary', '8,000', '61.5%'],
      ['Pay', '5,000', '38.5%'],
      ['Base pay', '3,000', '23.1%'],
      ['Overtime', '2,000', '15.4%'],
    ],
    ['Total revenue', '13,000'],
    [
      ['Fixed revenue', '0', '0.0%'],
      ['Variable revenue', '13,000', '100.0%'],
    ],
  );
  await expectRowsAsRead(
    statementTable(page, 'Expenses'),
    'Share of total expenses',
    [
      ['Living expenses', '800', '44.4%'],
      ['Food', '500', '27.8%'],
      ['Transportation', '300', '16.7%'],
      ['Other living expenses', '0', '0.0%'],
      ['Rent', '1,000', '55.6%'],
    ],
    ['Total expenses', '1,800'],
    [
      ['Fixed expenses', '0', '0.0%'],
      ['Variable expenses', '1,800', '100.0%'],
    ],
  );
  await expectTotalsAsRead(statementTable(page, 'Totals'), [
    ['Total revenue', '13,000'],
    ['Total expenses', '1,800'],
    ['Net income', '11,200'],
  ]);
  for (const name of ['Salary', 'Base pay']) {
    await expect(revenue.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expectBarsHidden(revenue, ['Salary', 'Pay', 'Base pay', 'Overtime']);
  await expectBarsHidden(statementTable(page, 'Expenses'), ['Living expenses', 'Food', 'Transportation', 'Rent']);
  await expectBarsHidden(statementTable(page, 'Totals'), ['Total revenue', 'Total expenses', 'Net income']);
});

test('draws bars beside a long Account name and a large amount without sideways scrolling, on a wide window and at 390px', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Expenses', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Long'), '125000000000', added(LONG_ACCOUNT_NAME)),
    spent(IN_JUNE, memoOf('Food'), '62500000000'),
  ]);

  await expectLongNameBars(page, JUNE, statementTable(page, 'Expenses'), [
    [LONG_ACCOUNT_NAME, 125_000_000_000],
    ['Food', 62_500_000_000],
  ]);
});
