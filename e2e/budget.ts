import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { namedTable, reportRow } from './report-tables';
import { BUDGET_PATH, withQuery } from './routes';
import { signIn } from './session';

export const MAY = '2026-05';

export const JUNE = '2026-06';

export const JULY = '2026-07';

export const IN_MAY = '2026-05-15';

export const IN_JUNE = '2026-06-15';

export const NO_PERCENTAGE = '\u2014';

export const budgetPath = (month: string): string => `${BUDGET_PATH}?month=${month}`;

export type BudgetTableName = 'Summary' | 'Expenses' | 'Revenue';

export type Column = 'Budget' | 'Actual' | 'Difference' | 'Percentage' | 'Last month';

export type BudgetRow = readonly [
  name: string,
  budget: string,
  actual: string,
  difference: string,
  percentage: string,
];

export const main = (page: Page): Locator => page.getByRole('main');

export const monthForm = (page: Page): Locator =>
  page.getByRole('form', { name: 'Budget month', exact: true });

export const monthField = (page: Page): Locator =>
  monthForm(page).getByLabel('Month', { exact: true });

export const showButton = (page: Page): Locator =>
  monthForm(page).getByRole('button', { name: 'Show', exact: true });

export const budgetTable = (page: Page, name: BudgetTableName): Locator => namedTable(page, name);

export const budgetTables = (page: Page): Locator => main(page).getByRole('table');

export const budgetRow = (page: Page, table: BudgetTableName, name: string): Locator =>
  reportRow(budgetTable(page, table), name);

export async function figureCell(table: Locator, row: string, column: Column): Promise<Locator> {
  const headers = table.getByRole('columnheader');
  await expect(table.getByRole('columnheader', { name: column, exact: true })).toHaveCount(1);
  const index = await headers.evaluateAll(
    (elements: readonly { readonly textContent: string | null }[], wanted) =>
      elements.findIndex((element) => element.textContent?.trim() === wanted),
    column,
  );
  const found = reportRow(table, row);
  return found.getByRole('rowheader').or(found.getByRole('cell')).nth(index);
}

export async function expectFigure(table: Locator, row: string, column: Column, figure: string): Promise<void> {
  await expect(await figureCell(table, row, column), `${column} of ${row}`).toHaveAccessibleName(figure);
}

export async function expectFigures(table: Locator, rows: readonly BudgetRow[]): Promise<void> {
  for (const [name, budget, actual, difference, percentage] of rows) {
    await expectFigure(table, name, 'Budget', budget);
    await expectFigure(table, name, 'Actual', actual);
    await expectFigure(table, name, 'Difference', difference);
    await expectFigure(table, name, 'Percentage', percentage);
  }
}

export async function expectBudgetTable(
  page: Page,
  name: BudgetTableName,
  rows: readonly BudgetRow[],
): Promise<void> {
  const table = budgetTable(page, name);
  await expect(table.getByRole('rowheader')).toHaveText(rows.map(([label]) => label));
  await expectFigures(table, rows);
}

export const planButton = (page: Page): Locator =>
  main(page)
    .getByRole('button', { name: 'Plan budget', exact: true })
    .or(main(page).getByRole('link', { name: 'Plan budget', exact: true }));

export const saveButton = (page: Page): Locator =>
  main(page).getByRole('button', { name: 'Save', exact: true });

export const cancelButton = (page: Page): Locator =>
  main(page)
    .getByRole('button', { name: 'Cancel', exact: true })
    .or(main(page).getByRole('link', { name: 'Cancel', exact: true }));

export const fillButton = (page: Page): Locator =>
  main(page).getByRole('button', { name: 'Fill from last month', exact: true });

export const amountField = (page: Page, account: string): Locator =>
  main(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: account, exact: true }) })
    .getByRole('textbox');

export type Amounts = Readonly<Record<string, string>>;

export async function expectView(page: Page, month: string): Promise<void> {
  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { month }));
  await expect(planButton(page)).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
}

export async function openPlan(page: Page, month: string): Promise<void> {
  await page.goto(budgetPath(month));
  await planButton(page).click();
  await expect(saveButton(page)).toBeVisible();
}

export async function fillAmounts(page: Page, amounts: Amounts): Promise<void> {
  for (const [account, amount] of Object.entries(amounts)) {
    await amountField(page, account).fill(amount);
  }
}

export async function savePlan(page: Page, month: string): Promise<void> {
  await saveButton(page).click();
  await expectView(page, month);
}

export async function planBudget(page: Page, month: string, amounts: Amounts): Promise<void> {
  await openPlan(page, month);
  await fillAmounts(page, amounts);
  await savePlan(page, month);
}

export const shownAmount = (amount: number): RegExp =>
  amount === 0
    ? /^0?$/
    : new RegExp(`^${amount.toLocaleString('en-US').replaceAll(',', ',?')}$`);

export async function expectAmounts(page: Page, amounts: Readonly<Record<string, number>>): Promise<void> {
  for (const [account, amount] of Object.entries(amounts)) {
    await expect(amountField(page, account), `the amount of ${account}`).toHaveValue(shownAmount(amount));
  }
}

export async function signInForBudget(page: Page, identifier?: string): Promise<void> {
  await signIn(page, { ...(identifier === undefined ? {} : { identifier }), accountsStartOn: BOOKS_OPEN });
}
