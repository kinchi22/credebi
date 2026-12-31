import { moneySchema, type AccountGroupId, type AccountId, type BudgetReportOutput, type BudgetSectionOutput } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { budgetColumnWidthsOf, budgetTextsOf } from './budget-figures';

const figures = (budget: number, actual: number) => ({
  budget: moneySchema.parse(budget),
  actual: moneySchema.parse(actual),
});

const account = (name: string, budget: number, actual: number) => ({
  kind: 'account' as const,
  account: name as AccountId,
  name,
  fixed: false,
  ...figures(budget, actual),
});

const group = (budget: number, actual: number, accounts: readonly ReturnType<typeof account>[]) => ({
  kind: 'group' as const,
  group: 'Living' as AccountGroupId,
  name: 'Living',
  collapsed: true,
  accounts: [...accounts],
  ...figures(budget, actual),
});

const section = (rows: BudgetSectionOutput['rows'], total = figures(0, 0)): BudgetSectionOutput => ({
  ...total,
  fixed: figures(0, 0),
  variable: total,
  rows,
});

const report = (parts: Partial<BudgetReportOutput>): BudgetReportOutput => ({
  revenue: section([]),
  expense: section([]),
  netIncome: figures(0, 0),
  unbudgetedMonths: [],
  ...parts,
});

describe("a row's figures as text", () => {
  it('writes the difference without a sign and the percentage whole', () => {
    expect(budgetTextsOf(figures(1000, 2500))).toEqual({
      budget: '1,000',
      actual: '2,500',
      difference: '1,500',
      percentage: '250%',
    });
  });

  it('writes a dash for the percentage of a Budget of 0', () => {
    expect(budgetTextsOf(figures(0, 5)).percentage).toBe('\u2014');
  });
});

describe('the room the Budget page reserves for its figures', () => {
  it('takes the longest of each figure from whichever table has it', () => {
    const widths = budgetColumnWidthsOf(
      report({
        expense: section([account('Food', 1_000_000, 1_000_000)]),
        revenue: section([account('Salary', 1, 25_000)]),
      }),
    );

    expect(widths.budget).toBe('1,000,000'.length);
    expect(widths.difference).toBe('24,999'.length);
    expect(widths.percentage).toBe('2500000%'.length);
  });

  it('counts the Accounts inside a collapsed group', () => {
    const widths = budgetColumnWidthsOf(
      report({ expense: section([group(10, 10, [account('Fare', 1_000_000, 0), account('Refund', -999_990, 0)])]) }),
    );

    expect(widths.budget).toBe('1,000,000'.length);
    expect(widths.difference).toBe('1,000,000'.length);
  });

  it('counts the minus sign of a negative actual and of its percentage', () => {
    const widths = budgetColumnWidthsOf(report({ expense: section([account('Refund', 1, -250_000)]) }));

    expect(widths.actualPixels).toBeCloseTo('-250,000'.length * 7.2);
    expect(widths.percentage).toBe('-25000000%'.length);
  });

  it('counts the totals, the fixed and variable parts and Net income, which only Summary shows', () => {
    const none = figures(0, 0);
    const wide = figures(12_345_678, 0);
    const budgetOf = (parts: Partial<BudgetReportOutput>) => budgetColumnWidthsOf(report(parts)).budget;

    for (const part of [
      { revenue: { ...section([]), ...wide } },
      { revenue: { ...section([]), fixed: wide, variable: none } },
      { expense: { ...section([]), variable: wide } },
      { netIncome: wide },
    ]) {
      expect(budgetOf(part)).toBe('12,345,678'.length);
    }
  });

  it('reserves in pixels the width of the widest actual, for the column of the bars', () => {
    const widths = budgetColumnWidthsOf(
      report({
        expense: section([account('Food', 0, 400_000)]),
        revenue: section([account('Salary', 0, 9)]),
      }),
    );

    expect(widths.actualPixels).toBeCloseTo(7 * 7.2);
  });
});
