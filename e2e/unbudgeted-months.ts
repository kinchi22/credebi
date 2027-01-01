import { expect, type Locator, type Page } from '@playwright/test';
import { budgetTable, expectFigure, main, type BudgetColumn, type BudgetTableName } from './budget';
import { memoOf, postEntries } from './entries';
import { helpTipButton, helpTipPanel, openHelpTip } from './help-tip';
import { spent } from './income-statement';

const EXPLANATION = /\bzero\b/i;

export const ACTUALS_COUNTED = /actuals/i;

export const ZERO_BUDGET = /(?<![0-9])0(?![0-9])/;

const OPENING = /^Months without a budget: /;

export const SHORTENED_MONTHS = ['2025-01', '2025-02', '2025-04', '2025-06', '2025-08', '2025-09', '2025-10'] as const;

export const SHORTENED_LINE = 'Jan\u2013Feb 2025, Apr 2025, Jun 2025 and 3 more months';

type ShownFigure = readonly [table: BudgetTableName, row: string, column: BudgetColumn, figure: string];

export const warningLine = (page: Page): Locator => main(page).getByText(OPENING);

export const warningTip = (page: Page, months: string): Locator =>
  helpTipButton(main(page), `Months without a budget: ${months}`);

export const tipStatus = (page: Page, explanation: RegExp | string = EXPLANATION): Locator =>
  main(page).getByRole('status').filter({ hasText: explanation });

export const warningPanel = (page: Page, months: string, explanation: RegExp | string = EXPLANATION): Locator =>
  helpTipPanel(warningTip(page, months), explanation);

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
  return warningPanel(page, months);
}

export async function spendIn(page: Page, months: readonly string[]): Promise<void> {
  await postEntries(
    page,
    months.map((month) => spent(`${month}-10`, memoOf('Spent'), '100')),
    10,
  );
}
