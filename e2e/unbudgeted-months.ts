import { expect, type Locator, type Page } from '@playwright/test';
import { budgetTable, expectFigure, main, type BudgetColumn, type BudgetTableName } from './budget';
import { memoOf, postEntries } from './entries';
import { helpTipButton } from './help-tip';
import { spent } from './income-statement';

export const EXPLANATION = /^(?=[\s\S]*actual)(?=[\s\S]*budget)(?=[\s\S]*(?:\b0\b|zero))/i;

const OPENING = /^No budget set/;

export type ShownFigure = readonly [table: BudgetTableName, row: string, column: BudgetColumn, figure: string];

export const warningLine = (page: Page): Locator => main(page).getByText(OPENING);

export const warningTip = (page: Page, months: string): Locator =>
  helpTipButton(main(page), `No budget set: ${months}`);

export const tipStatus = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  main(page).getByRole('status').filter({ hasText: explanation });

export const tipPanel = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  tipStatus(page, explanation).locator(':scope > *');

export const tipExplanation = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  main(page).getByRole('status').getByText(explanation);

export async function expectWarning(page: Page, months: string): Promise<void> {
  await expect(warningLine(page)).toHaveText(`No budget set: ${months}`);
}

export async function expectNoWarning(page: Page, ...[table, row, column, figure]: ShownFigure): Promise<void> {
  await expectFigure(budgetTable(page, table), row, column, figure);
  await expect(warningLine(page)).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: /^About No budget set/ })).toHaveCount(0);
}

export async function openWarningTip(page: Page, months: string): Promise<Locator> {
  await warningTip(page, months).click();
  await expect(tipExplanation(page)).toBeVisible();
  return tipStatus(page);
}

export async function spendIn(page: Page, months: readonly string[]): Promise<void> {
  await postEntries(
    page,
    months.map((month) => spent(`${month}-10`, memoOf('Spent'), '100')),
    10,
  );
}
