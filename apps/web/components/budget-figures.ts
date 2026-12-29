import { type BudgetReportOutput, type BudgetSectionOutput, type Money } from '@repo/contracts';
import { differenceOf, percentageOf, type BudgetFigures } from '@repo/core/budget';
import { formatAmount, NO_AMOUNT } from './amount';
import { figureWidth } from './budget-bar';

export type BudgetTexts = {
  readonly budget: string;
  readonly actual: string;
  readonly difference: string;
  readonly percentage: string;
};

export type BudgetColumnWidths = {
  readonly budget: number;
  readonly actualPixels: number;
  readonly difference: number;
  readonly percentage: number;
};

const amountText = (amount: { readonly ok: true; readonly value: Money } | { readonly ok: false }): string =>
  amount.ok ? formatAmount(amount.value) : NO_AMOUNT;

const percentageText = (figures: BudgetFigures): string => {
  const percentage = percentageOf(figures);
  return percentage === null ? NO_AMOUNT : `${String(percentage)}%`;
};

export function budgetTextsOf(figures: BudgetFigures): BudgetTexts {
  return {
    budget: formatAmount(figures.budget),
    actual: formatAmount(figures.actual),
    difference: amountText(differenceOf(figures)),
    percentage: percentageText(figures),
  };
}

export const figuresOfRows = (rows: BudgetSectionOutput['rows']): readonly BudgetFigures[] =>
  rows.flatMap((row) => (row.kind === 'group' ? [row, ...row.accounts] : [row]));

const figuresOfSection = (section: BudgetSectionOutput): readonly BudgetFigures[] => [
  section,
  section.fixed,
  section.variable,
  ...figuresOfRows(section.rows),
];

export function budgetColumnWidthsOf({ revenue, expense, netIncome }: BudgetReportOutput): BudgetColumnWidths {
  const texts = [...figuresOfSection(revenue), ...figuresOfSection(expense), netIncome].map(budgetTextsOf);
  const longest = (column: keyof BudgetTexts): number => Math.max(...texts.map((text) => text[column].length));
  return {
    budget: longest('budget'),
    actualPixels: Math.max(...texts.map(({ actual }) => figureWidth(actual))),
    difference: longest('difference'),
    percentage: longest('percentage'),
  };
}
