import { expect, test, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { addAccount, BOOKS_OPEN, boxOf, centre, type Box } from './accounts';
import { ACCENT_TEXT } from './assets-and-liabilities-trend';
import {
  budgetPath,
  budgetRow,
  budgetTable,
  expectFigure,
  expectFigures,
  figureCell,
  IN_MAY,
  MAY,
  IN_JUNE,
  JUNE,
  NO_PERCENTAGE,
  planBudget,
  signInForBudget,
  type BudgetTableName,
} from './budget';
import { backgroundOf, colourOf } from './colour';
import { type Account, added, entryOn, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { PHONE, TABLET_PORTRAIT, WIDE } from './viewport';

const REVENUE_BAR = 'rgb(85, 125, 16)';

const TOLERANCE = 2;

type Part = 'track' | 'actual' | 'over' | 'mark';

const bar = (row: Locator): Locator => row.getByTestId('budget-bar').filter({ visible: true });

const part = (row: Locator, name: Part): Locator =>
  row.getByTestId(`budget-bar-${name}`).filter({ visible: true });

const right = (box: Box): number => box.x + box.width;

const middle = (box: Box): number => centre(box).x;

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

async function expectProportional(page: Page, table: BudgetTableName, rows: readonly Planned[]): Promise<number> {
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
  const { width } = await boxOf(bar(budgetRow(page, table, largest.name)), 'the bar');
  return Math.max(...shown.flatMap((each) => [each.length.budget, each.length.actual])) / width;
}

test.describe('on a wide screen', () => {
  test.use({ viewport: WIDE });

  test('draws bars in proportion to their amounts within each section and within the summary, group subtotals included', async ({ page }) => {
    test.slow();
    await signInWithProportions(page);

    const expense = await expectProportional(page, 'Expenses', [['Living expenses', 540_000, 600_000], ...EXPENSES]);
    const revenue = await expectProportional(page, 'Revenue', [['Salary', 1_000_000, 900_000]]);
    expect(Math.abs(expense - revenue), 'each section fills its bars with its own largest amount').toBeLessThanOrEqual(0.02);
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

  test("writes the actual inside a long bar's end or beside a short one, the mark never crossing it", async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
    await postEntries(page, [
      spent(IN_JUNE, memoOf('Long'), '990000', added('Rent')),
      spent(IN_JUNE, memoOf('Just past'), '300000', 'Transportation'),
      spent(IN_JUNE, memoOf('Short'), '12345'),
    ]);
    await planBudget(page, JUNE, { Rent: '1000000', Transportation: '100000', Food: '100' });

    const long = budgetRow(page, 'Expenses', 'Rent');
    const longText = await boxOf(figureIn(long, '990,000').first(), 'the long actual');
    expect(right(longText)).toBeLessThanOrEqual((await actualEnd(long)) + TOLERANCE);
    expect((await actualEnd(long)) - right(longText)).toBeLessThanOrEqual(12);
    const short = budgetRow(page, 'Expenses', 'Food');
    const shortText = await boxOf(figureIn(short, '12,345').first(), 'the short actual');
    expect(shortText.x).toBeGreaterThanOrEqual((await actualEnd(short)) - TOLERANCE);
    expect(shortText.x - (await actualEnd(short))).toBeLessThanOrEqual(12);

    const scale = (await lengths(long)).budget / 1_000_000;
    const halfOf = async (name: string, figure: string): Promise<number> =>
      (await boxOf(figureIn(budgetRow(page, 'Expenses', name), figure).first(), `the actual of ${name}`)).width / 2;
    const pastBy = Math.round((await halfOf('Transportation', '300,000')) / scale);
    const aheadBy = Math.round(((await halfOf('Food', '12,345')) + 4) / scale);
    await planBudget(page, JUNE, {
      Transportation: String(300_000 - pastBy),
      Food: String(12_345 + aheadBy),
    });

    for (const [name, figure] of [
      ['Transportation', '300,000'],
      ['Food', '12,345'],
    ] as const) {
      const row = budgetRow(page, 'Expenses', name);
      const text = await boxOf(figureIn(row, figure).first(), `the actual of ${name}`);
      const mark = middle(await boxOf(part(row, 'mark'), `the mark of ${name}`));
      expect(mark > text.x + TOLERANCE && mark < right(text) - TOLERANCE, `the mark crosses the figure of ${name}`).toBe(false);
    }
    const ahead = budgetRow(page, 'Expenses', 'Food');
    const aheadText = await boxOf(figureIn(ahead, '12,345').first(), 'the short actual');
    expect(aheadText.x).toBeGreaterThanOrEqual((await actualEnd(ahead)) - TOLERANCE);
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
      await expect.poll(() => backgroundOf(part(row, 'actual'))).toBe(colour);
      const over = await backgroundOf(part(row, 'over'));
      expect(brightness(over), `the part past the Budget of ${name}`).toBeLessThan(brightness(colour));
      expect(await colourOf(figureIn(row, percentage).first())).toBe(over);
      expect(await colourOf(figureIn(row, difference).first())).toBe(over);
    }
    const within = budgetRow(page, 'Expenses', 'Transportation');
    const past = await backgroundOf(part(budgetRow(page, 'Expenses', 'Food'), 'over'));
    await expect(part(within, 'over')).toHaveCount(0);
    expect(await colourOf(figureIn(within, '50%').first())).not.toBe(past);
  });

  test('marks nothing as past on a row exactly met, unused or with nothing planned or spent', async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
    await postEntries(page, [
      earned(IN_MAY, memoOf('May pay'), '9000'),
      earned(IN_JUNE, memoOf('Pay'), '5000'),
      spent(IN_JUNE, memoOf('Met'), '2000'),
      spent(IN_JUNE, memoOf('Unplanned'), '700', 'Other living expenses'),
    ]);
    await planBudget(page, MAY, { Salary: '4000' });
    const pastRevenue = await backgroundOf(part(budgetRow(page, 'Revenue', 'Salary'), 'over'));
    await planBudget(page, JUNE, { Salary: '5000', Food: '2000', Transportation: '300' });

    const pastExpense = await backgroundOf(part(budgetRow(page, 'Expenses', 'Other living expenses'), 'over'));
    for (const [table, name, difference, percentage, past] of [
      ['Expenses', 'Food', '0', '100%', pastExpense],
      ['Revenue', 'Salary', '0', '100%', pastRevenue],
      ['Expenses', 'Transportation', '300', '0%', pastExpense],
      ['Expenses', 'Rent', '0', NO_PERCENTAGE, pastExpense],
    ] as const) {
      const row = budgetRow(page, table, name);
      await expectFigure(budgetTable(page, table), name, 'Percentage', percentage);
      await expect(part(row, 'over')).toHaveCount(0);
      for (const column of ['Difference', 'Percentage'] as const) {
        const shown = (await figureCell(budgetTable(page, table), name, column)).getByText(
          column === 'Difference' ? difference : percentage,
          { exact: true },
        );
        expect(await colourOf(shown.filter({ visible: true })), `${column} of ${name}`).not.toBe(past);
      }
    }
  });

  test('shades all that was spent on a Budget of 0, with its difference and dash, in the darker colour', async ({ page }) => {
    await signInForBudget(page);
    await postEntries(page, [spent(IN_JUNE, memoOf('Unplanned'), '700')]);
    await page.goto(budgetPath(JUNE));

    const row = budgetRow(page, 'Expenses', 'Food');
    await expectFigures(budgetTable(page, 'Expenses'), [['Food', '0', '700', '700', NO_PERCENTAGE]]);
    const past = await backgroundOf(part(row, 'over'));
    expect(brightness(past)).toBeLessThan(brightness(TYPE_COLOUR.Expenses));
    for (const column of ['Difference', 'Percentage'] as const) {
      const shown = (await figureCell(budgetTable(page, 'Expenses'), 'Food', column)).getByText(
        column === 'Difference' ? '700' : NO_PERCENTAGE,
        { exact: true },
      );
      expect(await colourOf(shown.filter({ visible: true })), column).toBe(past);
    }
  });

  test('shades the figures of a Net income planned at a loss only when the actual passes it, and draws no bar for one planned at 0', async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await postEntries(page, [
      earned(IN_MAY, memoOf('May pay'), '9000'),
      earned(IN_JUNE, memoOf('June pay'), '9000'),
    ]);
    await planBudget(page, MAY, { Salary: '4000' });
    const past = await backgroundOf(part(budgetRow(page, 'Summary', 'Net income'), 'over'));
    const netShade = async (column: 'Difference' | 'Percentage', figure: string): Promise<string> =>
      colourOf(
        (await figureCell(budgetTable(page, 'Summary'), 'Net income', column))
          .getByText(figure, { exact: true })
          .filter({ visible: true }),
      );

    await planBudget(page, JUNE, { Food: '3000' });
    await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-3,000', '9,000', '12,000', NO_PERCENTAGE]]);
    expect(await netShade('Difference', '12,000')).toBe(past);
    expect(await netShade('Percentage', NO_PERCENTAGE)).toBe(past);

    await postEntries(page, [spent(IN_JUNE, memoOf('June market'), '20000')]);
    await page.goto(budgetPath(JUNE));
    await expectFigures(budgetTable(page, 'Summary'), [['Net income', '-3,000', '-11,000', '8,000', NO_PERCENTAGE]]);
    expect(await netShade('Difference', '8,000')).not.toBe(past);
    expect(await netShade('Percentage', NO_PERCENTAGE)).not.toBe(past);

    await planBudget(page, JUNE, { Food: '3000', Salary: '3000' });
    await expectFigures(budgetTable(page, 'Summary'), [['Net income', '0', '-11,000', '11,000', NO_PERCENTAGE]]);
    await expect(part(budgetRow(page, 'Summary', 'Total revenue'), 'track')).toHaveCount(1);
    for (const each of ['track', 'actual', 'over', 'mark'] as const) {
      await expect(part(budgetRow(page, 'Summary', 'Net income'), each)).toHaveCount(0);
    }
  });

  test('shows a negative actual for revenue and for a Net income planned above 0, with no bar and no darker shade', async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await postEntries(page, [
      earned(IN_MAY, memoOf('May pay'), '9000'),
      entryOn(IN_JUNE, memoOf('Returned pay'), 'Salary', 'Cash', '3000'),
      spent(IN_JUNE, memoOf('Market'), '5000'),
    ]);
    await planBudget(page, MAY, { Salary: '4000' });
    const pastRevenue = await backgroundOf(part(budgetRow(page, 'Revenue', 'Salary'), 'over'));
    const pastNet = await backgroundOf(part(budgetRow(page, 'Summary', 'Net income'), 'over'));
    await planBudget(page, JUNE, { Salary: '10000', Food: '2000' });

    await expectFigures(budgetTable(page, 'Revenue'), [['Salary', '10,000', '-3,000', '13,000', '-30%']]);
    await expectFigures(budgetTable(page, 'Summary'), [
      ['Total revenue', '10,000', '-3,000', '13,000', '-30%'],
      ['Net income', '8,000', '-8,000', '16,000', '-100%'],
    ]);
    for (const [table, name, difference, past] of [
      ['Revenue', 'Salary', '13,000', pastRevenue],
      ['Summary', 'Net income', '16,000', pastNet],
    ] as const) {
      const row = budgetRow(page, table, name);
      await expect(part(row, 'track')).toHaveCount(1);
      await expect(part(row, 'actual')).toHaveCount(0);
      await expect(part(row, 'over')).toHaveCount(0);
      expect(await colourOf(figureIn(row, difference).first()), `the difference of ${name}`).not.toBe(past);
    }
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

test.describe('at 768px', () => {
  test.use({ viewport: TABLET_PORTRAIT });

  test("keeps each row's actual within the bar's column, the mark never crossing it", async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await addAccount(page, 'Revenue', { name: 'Bonus', activeFrom: BOOKS_OPEN });
    await addAccount(page, 'Revenue', { name: 'Side income', activeFrom: BOOKS_OPEN });
    await postEntries(page, [
      earned(IN_JUNE, memoOf('Pay'), '1100000'),
      earned(IN_JUNE, memoOf('Under'), '400000', added('Bonus')),
      earned(IN_JUNE, memoOf('Past'), '850000', added('Side income')),
    ]);
    await planBudget(page, JUNE, { Salary: '1200000', Bonus: '800000', 'Side income': '500000' });

    for (const [table, name, actual] of [
      ['Revenue', 'Salary', '1,100,000'],
      ['Revenue', 'Bonus', '400,000'],
      ['Revenue', 'Side income', '850,000'],
      ['Summary', 'Total revenue', '2,350,000'],
      ['Summary', 'Net income', '2,350,000'],
    ] as const) {
      await expectFigure(budgetTable(page, table), name, 'Actual', actual);
      const row = budgetRow(page, table, name);
      const cell = await figureCell(budgetTable(page, table), name, 'Actual');
      const text = await boxOf(cell.getByText(actual, { exact: true }).filter({ visible: true }).first(), `the actual of ${name}`);
      const column = await boxOf(bar(row), `the bar's column of ${name}`);
      const mark = middle(await boxOf(part(row, 'mark'), `the mark of ${name}`));
      expect(text.x, `the actual of ${name} starts within the bar's column`).toBeGreaterThanOrEqual(column.x - TOLERANCE);
      expect(right(text), `the actual of ${name} ends within the bar's column`).toBeLessThanOrEqual(right(column) + TOLERANCE);
      expect(mark > text.x + TOLERANCE && mark < right(text) - TOLERANCE, `the mark crosses the figure of ${name}`).toBe(false);
    }
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });

  test('fills each row with its bar, the actual written at its left and the budget at its right', async ({ page }) => {
    test.slow();
    await signInWithProportions(page);

    for (const [table, name, budget, actual, difference, percentage] of [
      ['Expenses', 'Living expenses', '540,000', '600,000', '60,000', '111%'],
      ['Expenses', 'Other living expenses', '100,000', '180,000', '80,000', '180%'],
      ['Revenue', 'Salary', '1,000,000', '900,000', '100,000', '90%'],
      ['Summary', 'Net income', '460,000', '300,000', '160,000', '65%'],
    ] as const) {
      const row = budgetRow(page, table, name);
      await expectFigures(budgetTable(page, table), [[name, budget, actual, difference, percentage]]);
      await expect(figureIn(row, difference).first()).toBeVisible();
      await expect(figureIn(row, percentage).first()).toBeVisible();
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
