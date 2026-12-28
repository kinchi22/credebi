import { expect, test, type Page } from '@playwright/test';
import {
  barLengths,
  barPart,
  budgetPath,
  budgetRow,
  budgetTable,
  expectBudgetTable,
  expectFigure,
  figureCell,
  fillAmounts,
  fillButton,
  rightEdge,
  IN_JUNE,
  IN_MAY,
  JUNE,
  MAY,
  openPlan,
  planBudget,
  type BudgetRow,
} from './budget';
import { boxOf } from './accounts';
import { backgroundOf } from './colour';
import { added, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { textBox } from './shares';
import { WIDE } from './viewport';
import { addFixed, fixedName, signInWithFixedAccounts } from './variability';

const PARTS = [
  ['Total revenue', ['Fixed revenue', 'Variable revenue']],
  ['Total expenses', ['Fixed expenses', 'Variable expenses']],
] as const;

const JUNE_SUMMARY: readonly BudgetRow[] = [
  ['Total revenue', '500,000', '490,000', '10,000', '98%'],
  ['Fixed revenue', '400,000', '400,000', '0', '100%'],
  ['Variable revenue', '100,000', '90,000', '10,000', '90%'],
  ['Total expenses', '200,000', '220,000', '20,000', '110%'],
  ['Fixed expenses', '150,000', '150,000', '0', '100%'],
  ['Variable expenses', '50,000', '70,000', '20,000', '140%'],
  ['Net income', '300,000', '270,000', '30,000', '90%'],
];

async function signInWithPlans(page: Page): Promise<void> {
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    spent(IN_MAY, memoOf('May rent'), '100000', added('Rent')),
    spent(IN_MAY, memoOf('May food'), '10000'),
    spent(IN_JUNE, memoOf('Rent'), '150000', added('Rent')),
    spent(IN_JUNE, memoOf('Food'), '70000'),
    earned(IN_JUNE, memoOf('Retainer'), '400000', added('Retainer')),
    earned(IN_JUNE, memoOf('Pay'), '90000'),
  ]);
  await planBudget(page, MAY, { Rent: '100000', Food: '40000' });
  await planBudget(page, JUNE, { Rent: '150000', Food: '50000', Retainer: '400000', Salary: '100000' });
}

test('shows the fixed and the variable part under Total revenue and Total expenses in Summary, with every figure', async ({ page }) => {
  test.slow();
  await signInWithPlans(page);
  await page.goto(budgetPath(JUNE));

  await expectBudgetTable(page, 'Summary', JUNE_SUMMARY);
});

const amountOf = (figure: string | undefined): number => Number(figure?.replaceAll(',', ''));

async function expectPartBars(page: Page, rows: readonly BudgetRow[]): Promise<void> {
  const summary = (name: string) => budgetRow(page, 'Summary', name);
  const figuresOf = (name: string) => {
    const [, budget, actual] = rows.find(([each]) => each === name) ?? [];
    return { budget: amountOf(budget), actual: amountOf(actual) };
  };
  const scale = (await barLengths(summary('Total revenue'))).budget / figuresOf('Total revenue').budget;
  const overColour = await backgroundOf(barPart(summary('Total expenses'), 'over'));

  for (const [total, parts] of PARTS) {
    const colour = await backgroundOf(barPart(summary(total), 'actual'));
    for (const part of parts) {
      const { budget, actual } = figuresOf(part);
      await expect(barPart(summary(part), 'track')).toHaveCount(1);
      const lengths = await barLengths(summary(part));
      expect(lengths.budget, `the Budget of ${part}`).toBeCloseTo(budget * scale, -1);
      expect(lengths.actual, `the actual of ${part}`).toBeCloseTo(actual * scale, -1);
      expect(await backgroundOf(barPart(summary(part), 'actual')), `the bar of ${part}`).toBe(colour);
      await expect(barPart(summary(part), 'over'), `the part of ${part} past its Budget`).toHaveCount(
        actual > budget ? 1 : 0,
      );
      if (actual > budget) {
        const track = await boxOf(barPart(summary(part), 'track'), `the track of ${part}`);
        const over = await boxOf(barPart(summary(part), 'over'), `the part of ${part} past its Budget`);
        expect(over.x, `the part of ${part} past its Budget starts at it`).toBeCloseTo(rightEdge(track), -1);
        expect(over.width).toBeCloseTo((actual - budget) * scale, -1);
        expect(await backgroundOf(barPart(summary(part), 'over'))).toBe(overColour);
      }
      const name = await textBox(summary(part).getByRole('rowheader'));
      const totalName = await textBox(summary(total).getByRole('rowheader'));
      expect(name.left, `${part} is indented`).toBeGreaterThan(totalName.left);
    }
  }
}

test("draws each part's bar in its type's colours, to the Summary's one scale, its name indented", async ({ page }) => {
  test.slow();
  await page.setViewportSize(WIDE);
  await signInWithPlans(page);
  await page.goto(budgetPath(JUNE));
  await expectBudgetTable(page, 'Summary', JUNE_SUMMARY);

  await expectPartBars(page, JUNE_SUMMARY);
});

const TWO_MONTHS_SUMMARY: readonly BudgetRow[] = [
  ['Total revenue', '500,000', '490,000', '10,000', '98%'],
  ['Fixed revenue', '400,000', '400,000', '0', '100%'],
  ['Variable revenue', '100,000', '90,000', '10,000', '90%'],
  ['Total expenses', '340,000', '350,000', '10,000', '103%'],
  ['Fixed expenses', '250,000', '250,000', '0', '100%'],
  ['Variable expenses', '90,000', '100,000', '10,000', '111%'],
  ['Net income', '160,000', '140,000', '20,000', '88%'],
];

test('sums each part over several months as the total is summed, with its bar', async ({ page }) => {
  test.slow();
  await page.setViewportSize(WIDE);
  await signInWithPlans(page);
  await postEntries(page, [spent(IN_MAY, memoOf('May extra'), '20000')]);
  await page.goto(budgetPath(MAY, JUNE));

  await expectBudgetTable(page, 'Summary', TWO_MONTHS_SUMMARY);
  await expectPartBars(page, TWO_MONTHS_SUMMARY);
});

async function expectPlannedParts(
  page: Page,
  parts: Readonly<Record<'Expenses' | 'Revenue', readonly [fixed: string, variable: string]>>,
): Promise<void> {
  for (const [table, [fixedLabel, variableLabel]] of [
    ['Expenses', ['Fixed expenses', 'Variable expenses']],
    ['Revenue', ['Fixed revenue', 'Variable revenue']],
  ] as const) {
    const [fixed, variable] = parts[table];
    await expectFigure(budgetTable(page, table), fixedLabel, 'Budget', fixed);
    await expectFigure(budgetTable(page, table), variableLabel, 'Budget', variable);
  }
}

test("follows what is typed and Fill from last month with the two parts below each plan section's total, the summary keeping its three rows", async ({ page }) => {
  test.slow();
  await signInWithFixedAccounts(page);
  await planBudget(page, MAY, { Rent: '100', Food: '40', Retainer: '300' });
  await openPlan(page, JUNE);
  const expenses = budgetTable(page, 'Expenses');

  await expect(expenses.getByRole('rowheader')).toHaveText([
    'Living expenses',
    'Food',
    'Transportation',
    'Other living expenses',
    fixedName('Rent'),
    'Total expenses',
    'Fixed expenses',
    'Variable expenses',
  ]);
  await expectPlannedParts(page, { Expenses: ['0', '0'], Revenue: ['0', '0'] });
  await fillAmounts(page, { Rent: '5000' });
  await expectPlannedParts(page, { Expenses: ['5,000', '0'], Revenue: ['0', '0'] });
  await fillAmounts(page, { Food: '700', Salary: '900', Retainer: '8000' });
  await expectPlannedParts(page, { Expenses: ['5,000', '700'], Revenue: ['8,000', '900'] });
  await expect(await figureCell(expenses, 'Fixed expenses', 'Last month')).toHaveText('');
  await expect(budgetTable(page, 'Summary').getByRole('rowheader')).toHaveText([
    'Total revenue',
    'Total expenses',
    'Net income',
  ]);

  await fillButton(page).click();

  await expectPlannedParts(page, { Expenses: ['100', '40'], Revenue: ['300', '0'] });
});

test('shows an em dash for a fixed part too large to show, as for its total', async ({ page }) => {
  await signInWithFixedAccounts(page);
  await addFixed(page, 'Expenses', 'Lease');
  await openPlan(page, JUNE);
  const largest = String(Number.MAX_SAFE_INTEGER);

  await fillAmounts(page, { Rent: largest, Lease: largest, Food: '5' });

  await expectFigure(budgetTable(page, 'Expenses'), 'Fixed expenses', 'Budget', '\u2014');
  await expectFigure(budgetTable(page, 'Expenses'), 'Total expenses', 'Budget', '\u2014');
  await expectFigure(budgetTable(page, 'Expenses'), 'Variable expenses', 'Budget', '5');
  await expectFigure(budgetTable(page, 'Revenue'), 'Fixed revenue', 'Budget', '0');
});
