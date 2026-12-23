import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { boxOf, type Box } from './accounts';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import {
  budgetRow,
  budgetTable,
  expectFigures,
  IN_JUNE,
  JUNE,
  NO_PERCENTAGE,
  planBudget,
  signInForBudget,
  type BudgetTableName,
} from './budget';
import { colourOf } from './colour';
import { type Account, entryOn, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { PHONE, WIDE } from './viewport';

const REVENUE_BAR = 'rgb(85, 125, 16)';

const TOLERANCE = 2;

type Part = 'track' | 'actual' | 'over' | 'mark';

const bar = (row: Locator): Locator => row.getByTestId('budget-bar').filter({ visible: true });

const part = (row: Locator, name: Part): Locator =>
  row.getByTestId(`budget-bar-${name}`).filter({ visible: true });

const right = (box: Box): number => box.x + box.width;

const middle = (box: Box): number => box.x + box.width / 2;

const figureIn = (row: Locator, figure: string): Locator =>
  row.getByText(figure, { exact: true }).filter({ visible: true });

async function actualEnd(row: Locator): Promise<number> {
  await expect(part(row, 'actual').or(part(row, 'over')).first()).toBeVisible();
  const boxes = await Promise.all(
    (await part(row, 'actual').or(part(row, 'over')).all()).map((each) => boxOf(each, 'the actual bar')),
  );
  return Math.max(...boxes.map(right));
}

async function lengths(row: Locator): Promise<{ readonly budget: number; readonly actual: number }> {
  const origin = (await boxOf(bar(row), 'the bar')).x;
  const track = await boxOf(part(row, 'track'), 'the track');
  return { budget: right(track) - origin, actual: (await actualEnd(row)) - origin };
}

const background = (element: Locator): Promise<string> =>
  element.evaluate(
    (each: { readonly ownerDocument: { readonly defaultView: { getComputedStyle: (element: unknown) => { readonly backgroundColor: string } } | null } }) =>
      each.ownerDocument.defaultView?.getComputedStyle(each).backgroundColor ?? '',
  );

const brightness = (colour: string): number =>
  (colour.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).reduce((sum, channel) => sum + Number(channel), 0);

type Planned = readonly [name: string, budget: number, actual: number];

const EXPENSES: readonly (readonly [account: Account, budget: number, actual: number])[] = [
  ['Food', 400_000, 400_000],
  ['Transportation', 40_000, 20_000],
  ['Other living expenses', 100_000, 180_000],
];

async function signInWithProportions(page: Page): Promise<void> {
  await signInForBudget(page);
  await postEntries(
    page,
    EXPENSES.map(([account, , actual]) =>
      entryOn(IN_JUNE, memoOf(account), account, 'Cash', String(actual)),
    ),
  );
  await postEntries(page, [earned(IN_JUNE, memoOf('Pay'), '900000')]);
  await planBudget(page, JUNE, {
    ...Object.fromEntries(EXPENSES.map(([account, budget]) => [account, String(budget)])),
    Salary: '1000000',
  });
}

async function expectProportional(page: Page, table: BudgetTableName, rows: readonly Planned[]): Promise<void> {
  const shown = await Promise.all(
    rows.map(async ([name, budget, actual]) => {
      const row = budgetRow(page, table, name);
      return { name, budget, actual, length: await lengths(row), origin: (await boxOf(bar(row), 'the bar')).x };
    }),
  );
  const largest = shown.reduce((found, each) => (each.budget > found.budget ? each : found));
  const scale = largest.length.budget / largest.budget;
  expect(largest.length.budget).toBeGreaterThan(50);
  for (const each of shown) {
    expect(Math.abs(each.origin - largest.origin), `${each.name} starts where the others do`).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs(each.length.budget - each.budget * scale), `budget of ${each.name}`).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs(each.length.actual - each.actual * scale), `actual of ${each.name}`).toBeLessThanOrEqual(TOLERANCE);
  }
}

test.describe('on a wide screen', () => {
  test.use({ viewport: WIDE });

  test('draws bars in proportion to their amounts within each section and within the summary, group subtotals included', async ({ page }) => {
    test.slow();
    await signInWithProportions(page);

    await expectProportional(page, 'Expenses', [['Living expenses', 540_000, 600_000], ...EXPENSES]);
    await expectProportional(page, 'Revenue', [['Salary', 1_000_000, 900_000]]);
    await expectProportional(page, 'Summary', [
      ['Total revenue', 1_000_000, 900_000],
      ['Total expenses', 540_000, 600_000],
      ['Net income', 460_000, 300_000],
    ]);
  });

  test('marks where each Budget ends, the part past it starting there', async ({ page }) => {
    test.slow();
    await signInWithProportions(page);

    for (const [name] of EXPENSES) {
      const row = budgetRow(page, 'Expenses', name);
      const track = await boxOf(part(row, 'track'), 'the track');
      const mark = await boxOf(part(row, 'mark'), 'the mark');
      expect(Math.abs(middle(mark) - right(track)), `the mark of ${name}`).toBeLessThanOrEqual(TOLERANCE);
    }
    const over = budgetRow(page, 'Expenses', 'Other living expenses');
    const track = await boxOf(part(over, 'track'), 'the track');
    expect(Math.abs((await boxOf(part(over, 'over'), 'the part past')).x - right(track))).toBeLessThanOrEqual(TOLERANCE);
    await expect(part(budgetRow(page, 'Expenses', 'Food'), 'over')).toHaveCount(0);
    await expect(part(budgetRow(page, 'Expenses', 'Transportation'), 'over')).toHaveCount(0);
  });

  test("writes the actual inside a long bar's end and beside a short one, the mark never crossing it", async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await postEntries(page, [
      spent(IN_JUNE, memoOf('Long'), '990000'),
      spent(IN_JUNE, memoOf('Short'), '12345', 'Transportation'),
      spent(IN_JUNE, memoOf('Just past'), '402000', 'Other living expenses'),
    ]);
    await planBudget(page, JUNE, { Food: '1000000', 'Other living expenses': '400000' });

    for (const [name, figure] of [
      ['Food', '990,000'],
      ['Other living expenses', '402,000'],
    ] as const) {
      const row = budgetRow(page, 'Expenses', name);
      const text = await boxOf(figureIn(row, figure).first(), `the actual of ${name}`);
      const mark = middle(await boxOf(part(row, 'mark'), `the mark of ${name}`));
      expect(mark > text.x + TOLERANCE && mark < right(text) - TOLERANCE, `the mark crosses the figure of ${name}`).toBe(false);
    }
    const long = budgetRow(page, 'Expenses', 'Food');
    const longText = await boxOf(figureIn(long, '990,000').first(), 'the long actual');
    expect(right(longText)).toBeLessThanOrEqual((await actualEnd(long)) + TOLERANCE);
    expect((await actualEnd(long)) - right(longText)).toBeLessThanOrEqual(12);

    const short = budgetRow(page, 'Expenses', 'Transportation');
    const shortText = await boxOf(figureIn(short, '12,345').first(), 'the short actual');
    expect(shortText.x).toBeGreaterThanOrEqual((await actualEnd(short)) - TOLERANCE);
    expect(shortText.x - (await actualEnd(short))).toBeLessThanOrEqual(12);
  });

  test("shades expense, revenue and Net income bars in their colours, and the part past a Budget, with its percentage and difference, in a darker one", async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await postEntries(page, [
      earned(IN_JUNE, memoOf('Pay'), '150000'),
      spent(IN_JUNE, memoOf('Past'), '30000'),
      spent(IN_JUNE, memoOf('Within'), '5000', 'Transportation'),
    ]);
    await planBudget(page, JUNE, { Salary: '100000', Food: '20000', Transportation: '10000' });

    for (const [table, name, colour, percentage, difference] of [
      ['Expenses', 'Food', TYPE_COLOUR.Expenses, '150%', '10,000'],
      ['Revenue', 'Salary', REVENUE_BAR, '150%', '50,000'],
      ['Summary', 'Net income', ACCENT_TEXT, '164%', '45,000'],
    ] as const) {
      const row = budgetRow(page, table, name);
      await expect.poll(() => background(part(row, 'actual'))).toBe(colour);
      const over = await background(part(row, 'over'));
      expect(brightness(over), `the part past the Budget of ${name}`).toBeLessThan(brightness(colour));
      expect(await colourOf(figureIn(row, percentage).first())).toBe(over);
      expect(await colourOf(figureIn(row, difference).first())).toBe(over);
    }
    const within = budgetRow(page, 'Expenses', 'Transportation');
    const past = await background(part(budgetRow(page, 'Expenses', 'Food'), 'over'));
    await expect(part(within, 'over')).toHaveCount(0);
    expect(await colourOf(figureIn(within, '50%').first())).not.toBe(past);
  });

  test('draws no bar for an actual of 0 or less, and none at all for a Net income planned at a loss', async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await postEntries(page, [
      entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Food', '2000'),
      earned(IN_JUNE, memoOf('Pay'), '7000'),
    ]);
    await planBudget(page, JUNE, { Salary: '1000', Food: '5000', Transportation: '3000' });

    for (const name of ['Food', 'Transportation']) {
      const row = budgetRow(page, 'Expenses', name);
      await expect(part(row, 'track')).toHaveCount(1);
      await expect(part(row, 'actual')).toHaveCount(0);
      await expect(part(row, 'over')).toHaveCount(0);
    }
    await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-7,000', '9,000', '16,000', NO_PERCENTAGE]]);
    await expect(part(budgetRow(page, 'Summary', 'Total revenue'), 'track')).toHaveCount(1);
    for (const each of ['track', 'actual', 'over', 'mark'] as const) {
      await expect(part(budgetRow(page, 'Summary', 'Net income'), each)).toHaveCount(0);
    }
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });

  test('fills each row with its bar, the actual written at its left and the budget at its right', { tag: '@webkit' }, async ({ page }) => {
    test.slow();
    await signInWithProportions(page);

    for (const [table, name, actual, budget] of [
      ['Expenses', 'Living expenses', '600,000', '540,000'],
      ['Expenses', 'Other living expenses', '180,000', '100,000'],
      ['Revenue', 'Salary', '900,000', '1,000,000'],
      ['Summary', 'Net income', '300,000', '460,000'],
    ] as const) {
      const row = budgetRow(page, table, name);
      const drawn = await boxOf(bar(row), `the bar of ${name}`);
      const whole = await boxOf(row, `the row of ${name}`);
      expect(drawn.width).toBeGreaterThanOrEqual(whole.width * 0.9);
      const left = await boxOf(figureIn(row, actual).first(), `the actual of ${name}`);
      const last = await boxOf(figureIn(row, budget).first(), `the budget of ${name}`);
      for (const box of [left, last]) {
        expect(box.x).toBeGreaterThanOrEqual(drawn.x - TOLERANCE);
        expect(right(box)).toBeLessThanOrEqual(right(drawn) + TOLERANCE);
        expect(box.y + box.height / 2).toBeGreaterThanOrEqual(drawn.y);
        expect(box.y + box.height / 2).toBeLessThanOrEqual(drawn.y + drawn.height);
      }
      expect(middle(left)).toBeLessThan(middle(drawn));
      expect(middle(last)).toBeGreaterThan(middle(drawn));
      expect(left.x - drawn.x).toBeLessThanOrEqual(16);
      expect(right(drawn) - right(last)).toBeLessThanOrEqual(16);
    }
  });
});
