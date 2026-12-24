import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR, TYPE_TINT } from './account-type-cues';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import {
  budgetPath,
  budgetRow,
  budgetTable,
  expectFigures,
  expectNotPast,
  fillBehind,
  IN_JUNE,
  JUNE,
  NO_FILL,
  NO_PERCENTAGE,
  planBudget,
  REVENUE_BAR,
  shownFigure,
  signInForBudget,
  SURFACE,
  type BudgetTableName,
  type RowAgainstBar,
} from './budget';
import { backgroundOf, colourOf } from './colour';
import { memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { fontsSettled, SEMIBOLD, textBox, textStyle } from './shares';
import { PHONE, WIDE } from './viewport';

async function expectPast(page: Page, rows: readonly RowAgainstBar[]): Promise<void> {
  for (const [table, name, difference, percentage, barColour] of rows) {
    const amount = await shownFigure(budgetTable(page, table), name, 'Difference', difference);
    expect(await colourOf(amount), `the difference of ${name}`).toBe(barColour);
    const share = await shownFigure(budgetTable(page, table), name, 'Percentage', percentage);
    expect(await colourOf(share), `the percentage of ${name}`).toBe(SURFACE);
    expect(await fillBehind(share), `the fill behind the percentage of ${name}`).toBe(barColour);
    for (const figure of [amount, share]) {
      expect((await textStyle(figure)).fontWeight, `the figures of ${name} are semibold`).toBeGreaterThanOrEqual(SEMIBOLD);
    }
  }
}

async function expectNotSemibold(page: Page, rows: readonly RowAgainstBar[]): Promise<void> {
  for (const [table, name, difference, percentage] of rows) {
    for (const [column, figure] of [
      ['Difference', difference],
      ['Percentage', percentage],
    ] as const) {
      const shown = await shownFigure(budgetTable(page, table), name, column, figure);
      expect((await textStyle(shown)).fontWeight, `the ${column} of ${name} is not semibold`).toBeLessThan(SEMIBOLD);
    }
  }
}

async function expectPercentagesLevel(page: Page, rows: readonly RowAgainstBar[]): Promise<void> {
  const edges = new Map<BudgetTableName, number>();
  for (const [table, name, , percentage] of rows) {
    await fontsSettled(budgetTable(page, table));
    const { right } = await textBox(await shownFigure(budgetTable(page, table), name, 'Percentage', percentage));
    const edge = edges.get(table) ?? right;
    edges.set(table, edge);
    expect(right, `the percentage of ${name} ends where the others of ${table} do`).toBeCloseTo(edge, 0);
  }
}

const TRANSPORTATION: RowAgainstBar = ['Expenses', 'Transportation', '25,000', '17%', TYPE_COLOUR.Expenses];

const PAST: readonly RowAgainstBar[] = [
  ['Summary', 'Total revenue', '50,000', '150%', REVENUE_BAR],
  ['Summary', 'Net income', '64,300', '229%', ACCENT_TEXT],
  ['Expenses', 'Food', '10,000', '150%', TYPE_COLOUR.Expenses],
  ['Expenses', 'Other living expenses', '700', NO_PERCENTAGE, TYPE_COLOUR.Expenses],
  ['Revenue', 'Salary', '50,000', '150%', REVENUE_BAR],
];

const NOT_PAST: readonly RowAgainstBar[] = [
  ['Summary', 'Total expenses', '14,300', '71%', TYPE_COLOUR.Expenses],
  ['Expenses', 'Living expenses', '14,300', '71%', TYPE_COLOUR.Expenses],
  TRANSPORTATION,
];

async function signInWithRowsPastAndWithin(page: Page): Promise<void> {
  await signInForBudget(page);
  await postEntries(page, [
    earned(IN_JUNE, memoOf('Pay'), '150000'),
    spent(IN_JUNE, memoOf('Past'), '30000'),
    spent(IN_JUNE, memoOf('Within'), '5000', 'Transportation'),
    spent(IN_JUNE, memoOf('Unplanned'), '700', 'Other living expenses'),
  ]);
  await planBudget(page, JUNE, { Salary: '100000', Food: '20000', Transportation: '30000' });
}

for (const [screen, viewport] of [
  ['on a wide screen', WIDE],
  ['on a phone', PHONE],
] as const) {
  test.describe(screen, () => {
    test.use({ viewport });

    test("writes the difference of a row past its Budget in its bar's colour and its percentage in white on a fill of it, every percentage ending at one edge", async ({ page }) => {
      test.slow();
      await signInWithRowsPastAndWithin(page);

      await expectPast(page, PAST);
      await expectNotPast(page, NOT_PAST);
      await expectNotSemibold(page, [TRANSPORTATION]);
      await expectPercentagesLevel(page, [...PAST, ...NOT_PAST]);
    });
  });
}

test('fills behind the dash of spending on a Budget of 0, on an Account, its group and the total', async ({ page }) => {
  await signInForBudget(page);
  await postEntries(page, [spent(IN_JUNE, memoOf('Unplanned'), '700')]);
  await page.goto(budgetPath(JUNE));

  await expectFigures(budgetTable(page, 'Expenses'), [['Food', '0', '700', '700', NO_PERCENTAGE]]);
  await expectPast(page, [
    ['Expenses', 'Food', '700', NO_PERCENTAGE, TYPE_COLOUR.Expenses],
    ['Expenses', 'Living expenses', '700', NO_PERCENTAGE, TYPE_COLOUR.Expenses],
    ['Summary', 'Total expenses', '700', NO_PERCENTAGE, TYPE_COLOUR.Expenses],
  ]);
});

test('fills behind the dash of a Net income planned at a loss only when the actual passes it', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await postEntries(page, [earned(IN_JUNE, memoOf('Pay'), '9000')]);
  await planBudget(page, JUNE, { Food: '3000' });

  await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-3,000', '9,000', '12,000', NO_PERCENTAGE]]);
  await expectPast(page, [['Summary', 'Net income', '12,000', NO_PERCENTAGE, ACCENT_TEXT]]);

  await postEntries(page, [spent(IN_JUNE, memoOf('Market'), '20000')]);
  await page.goto(budgetPath(JUNE));

  await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-3,000', '-11,000', '8,000', NO_PERCENTAGE]]);
  await expectNotPast(page, [['Summary', 'Net income', '8,000', NO_PERCENTAGE, ACCENT_TEXT]]);
});

test("tints each bar's track for its own kind, expense and revenue in their type's tint and Net income in a third", async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, JUNE, { Salary: '10000', Food: '5000' });
  const trackOf = (table: BudgetTableName, name: string): Locator =>
    budgetRow(page, table, name).getByTestId('budget-bar-track').filter({ visible: true });

  for (const [table, name, tint] of [
    ['Expenses', 'Food', TYPE_TINT.Expenses],
    ['Revenue', 'Salary', TYPE_TINT.Revenue],
    ['Summary', 'Total expenses', TYPE_TINT.Expenses],
    ['Summary', 'Total revenue', TYPE_TINT.Revenue],
  ] as const) {
    await expect.poll(() => backgroundOf(trackOf(table, name)), `the track of ${name}`).toBe(tint);
  }
  const net = await backgroundOf(trackOf('Summary', 'Net income'));
  expect([NO_FILL, TYPE_TINT.Expenses, TYPE_TINT.Revenue]).not.toContain(net);
});
