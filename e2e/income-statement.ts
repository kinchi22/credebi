import { expect, type Locator, type Page } from '@playwright/test';
import { expectRows, namedTable, type ReportPanels, type ReportRow } from './report-tables';
import { shownDay } from './day-input';
import { entryOn, type LineAccount, type TwoLineEntry } from './entries';
import { submitAndAwaitQuery } from './routes';

export const periodForm = (page: Page): Locator =>
  page.getByRole('form', { name: 'Statement period', exact: true });

export const periodFrom = (page: Page): Locator =>
  periodForm(page).getByLabel('From', { exact: true });

export const periodTo = (page: Page): Locator =>
  periodForm(page).getByLabel('To', { exact: true });

export const showButton = (page: Page): Locator =>
  periodForm(page).getByRole('button', { name: 'Show', exact: true });

export async function showStatement(page: Page, from: string, to: string): Promise<void> {
  await expect(periodForm(page)).toBeVisible();
  await expect(periodFrom(page)).not.toHaveValue('');
  await periodFrom(page).fill(from);
  await periodTo(page).fill(to);
  await submitAndAwaitQuery(page, periodForm(page), showButton(page));
}

export async function expectPeriod(page: Page, from: string, to: string): Promise<void> {
  await expect(periodFrom(page)).toHaveValue(shownDay(from));
  await expect(periodTo(page)).toHaveValue(shownDay(to));
}

export type StatementTable = 'Revenue' | 'Expenses' | 'Totals';

export const statementTable = (page: Page, name: StatementTable): Locator => namedTable(page, name);

export const statementPanels = (page: Page): ReportPanels => ({
  left: statementTable(page, 'Expenses'),
  right: statementTable(page, 'Revenue'),
  totals: statementTable(page, 'Totals'),
});

export type Statement = {
  readonly revenue: readonly ReportRow[];
  readonly totalRevenue: string;
  readonly expenses: readonly ReportRow[];
  readonly totalExpense: string;
  readonly netIncome: string;
};

export async function expectStatement(page: Page, statement: Statement): Promise<void> {
  await expectRows(statementTable(page, 'Revenue'), [
    ...statement.revenue,
    ['Total revenue', statement.totalRevenue],
    ['Fixed revenue', '0'],
    ['Variable revenue', statement.totalRevenue],
  ]);
  await expectRows(statementTable(page, 'Expenses'), [
    ...statement.expenses,
    ['Total expenses', statement.totalExpense],
    ['Fixed expenses', '0'],
    ['Variable expenses', statement.totalExpense],
  ]);
  await expectRows(statementTable(page, 'Totals'), [
    ['Total revenue', statement.totalRevenue],
    ['Total expenses', statement.totalExpense],
    ['Net income', statement.netIncome],
  ]);
}

export const spent = (day: string, memo: string, amount: string, account: LineAccount = 'Food'): TwoLineEntry =>
  entryOn(day, memo, account, 'Cash', amount);

export const earned = (day: string, memo: string, amount: string, account: LineAccount = 'Salary'): TwoLineEntry =>
  entryOn(day, memo, 'Cash', account, amount);
