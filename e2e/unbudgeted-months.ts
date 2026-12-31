import { expect, type Locator, type Page } from '@playwright/test';
import { budgetTable, expectFigure, main, type BudgetColumn, type BudgetTableName } from './budget';
import { memoOf, postEntries } from './entries';
import { helpTipButton, openHelpTip } from './help-tip';
import { spent } from './income-statement';

const EXPLANATION = /\bzero\b/i;

export const ACTUALS_COUNTED = /actuals/i;

export const ZERO_BUDGET = /(?<![0-9])0(?![0-9])/;

const OPENING = /^Months without a budget: /;

type ShownFigure = readonly [table: BudgetTableName, row: string, column: BudgetColumn, figure: string];

export const warningLine = (page: Page): Locator => main(page).getByText(OPENING);

export const warningTip = (page: Page, months: string): Locator =>
  helpTipButton(main(page), `Months without a budget: ${months}`);

export const tipStatus = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  main(page).getByRole('status').filter({ hasText: explanation });

export const tipPanel = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  tipStatus(page, explanation).locator(':scope > *');

export const tipExplanation = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  main(page).getByRole('status').getByText(explanation);

export async function expectWarning(page: Page, months: string): Promise<void> {
  await expect(warningLine(page)).toHaveText(`Months without a budget: ${months}`);
}

export async function expectNoWarning(page: Page, ...[table, row, column, figure]: ShownFigure): Promise<void> {
  await expectFigure(budgetTable(page, table), row, column, figure);
  await expect(warningLine(page)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /^About Months without a budget/ })).toHaveCount(0);
}

export async function openWarningTip(page: Page, months: string): Promise<Locator> {
  await openHelpTip(warningTip(page, months), tipExplanation(page));
  return tipStatus(page);
}

export async function spendIn(page: Page, months: readonly string[]): Promise<void> {
  await postEntries(
    page,
    months.map((month) => spent(`${month}-10`, memoOf('Spent'), '100')),
    10,
  );
}
