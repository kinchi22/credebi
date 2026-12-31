import { expect, type Locator, type Page } from '@playwright/test';
import { shownDay } from './day-input';
import { escaped } from './entries';
import { statementTable } from './income-statement';
import { expectRows, reportRow, reportTables } from './report-tables';
import {
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  queryOf,
  rangePath,
  submitAndAwaitQuery,
  withQuery,
} from './routes';

export const SERIES = ['Total revenue', 'Total expenses', 'Net income'] as const;

export type Series = (typeof SERIES)[number];

export const UNITS = ['month', 'quarter', 'year'] as const;

export type TrendUnit = (typeof UNITS)[number];

export const UNIT_NAMES: Readonly<Record<TrendUnit, string>> = {
  month: 'Month',
  quarter: 'Quarter',
  year: 'Year',
};

export const incomeTrendPath = (from: string, to: string, unit?: TrendUnit): string =>
  `${rangePath(INCOME_STATEMENT_TREND_PATH, from, to)}${unit === undefined ? '' : `&unit=${unit}`}`;

export const trendForm = (page: Page): Locator => page.getByRole('main').getByRole('form');

export const fromMonth = (page: Page): Locator => trendForm(page).getByLabel('From month', { exact: true });

export const toMonth = (page: Page): Locator => trendForm(page).getByLabel('To month', { exact: true });

export const showButton = (page: Page): Locator => trendForm(page).getByRole('button', { name: 'Show', exact: true });

export const unitChoices = (page: Page): Locator => trendForm(page).getByRole('radio');

export const unitChoice = (page: Page, unit: TrendUnit): Locator =>
  trendForm(page).getByRole('radio', { name: UNIT_NAMES[unit], exact: true });

export async function showIncomeTrend(page: Page, from: string, to: string): Promise<void> {
  await expect(trendForm(page)).toBeVisible();
  await fromMonth(page).fill(from);
  await toMonth(page).fill(to);
  await submitAndAwaitQuery(page, trendForm(page), showButton(page));
}

export async function expectRange(page: Page, from: string, to: string): Promise<void> {
  await expect(fromMonth(page)).toHaveValue(shownDay(from));
  await expect(toMonth(page)).toHaveValue(shownDay(to));
}

export async function expectUnit(page: Page, unit: TrendUnit): Promise<void> {
  await expect(unitChoice(page, unit)).toBeChecked();
  await expect
    .poll(() => {
      const values = queryOf(page).getAll('unit');
      if (unit === 'month' && values.length === 0) return unit;
      return values.join();
    })
    .toBe(unit);
}

export async function chooseUnit(page: Page, unit: TrendUnit): Promise<void> {
  await unitChoice(page, unit).check();
  await expect(page).toHaveURL(withQuery(INCOME_STATEMENT_TREND_PATH, { unit }));
}

export const trendChart = (page: Page): Locator => page.getByRole('main').getByRole('application');

export const trendTable = reportTables;

export const legendItem = (page: Page, series: string): Locator =>
  page.getByRole('main').getByRole('button', { name: series, exact: true });

export const trendTooltip = (page: Page): Locator => page.getByRole('main').getByRole('tooltip');

export const nothingInRange = (page: Page): Locator => page.getByRole('main').getByText(/no revenue or expense/i);

export type Amounts = readonly [revenue: string, expense: string, netIncome: string];

export type Period = readonly [name: string, revenue: string, expense: string, netIncome: string];

export const NOTHING: Amounts = ['0', '0', '0'];

export const period = (name: string, amounts: Amounts = NOTHING): Period => [name, ...amounts];

export const revenueOnly = (amount: string): Amounts => [amount, '0', amount];

const TOTAL_ROW = /total/i;

export const totalCells = (page: Page): Locator => reportRow(trendTable(page), TOTAL_ROW).getByRole('cell');

export const periodCells = (page: Page, name: string): Locator => reportRow(trendTable(page), name).getByRole('cell');

export const periodLink = (page: Page, name: string): Locator =>
  trendTable(page).getByRole('link', { name, exact: true });

export async function expectPeriods(page: Page, total: Amounts, periods: readonly Period[]): Promise<void> {
  await expect(trendChart(page)).toBeVisible();
  const table = trendTable(page);
  await expect(table).toHaveCount(1);
  await expect(table.getByRole('columnheader')).toHaveText([/\S/, ...SERIES]);
  await expect(table.getByRole('rowheader')).toHaveText([TOTAL_ROW, ...periods.map(([name]) => name)]);
  await expect(totalCells(page)).toHaveText([...total]);
  for (const [name, ...amounts] of periods) {
    await expect(periodCells(page, name)).toHaveText(amounts);
  }
}

export async function expectNoReport(
  page: Page,
  form: Locator = trendForm(page),
  series: readonly string[] = SERIES,
): Promise<void> {
  await expect(form).toBeVisible();
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendTable(page)).toHaveCount(0);
  for (const name of series) {
    await expect(legendItem(page, name)).toHaveCount(0);
  }
}

export async function expectNothingInRange(page: Page): Promise<void> {
  await expect(nothingInRange(page)).toBeVisible();
  await expectNoReport(page);
}

export async function expectRefused(page: Page, explaining: RegExp): Promise<void> {
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText(explaining);
  await expect(alert.getByRole('button')).toHaveCount(0);
  await expectNoReport(page);
}

const shownValue = (series: string, amount: string): RegExp =>
  new RegExp(`${escaped(series)}\\s*${escaped(amount)}(?![\\d,.])`);

export async function expectTooltip(page: Page, [name, ...amounts]: Period): Promise<void> {
  const tooltip = trendTooltip(page);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(name);
  for (const [index, series] of SERIES.entries()) {
    await expect(tooltip).toContainText(shownValue(series, amounts[index] ?? ''));
  }
}

export async function followPeriod(page: Page, name: string, from: string, to: string): Promise<void> {
  await periodLink(page, name).click();
  await expect(page).toHaveURL(withQuery(INCOME_STATEMENT_PATH, { from, to }));
}

export async function expectStatementTotals(page: Page, [revenue, expense, netIncome]: Amounts): Promise<void> {
  const totals = statementTable(page, 'Totals');
  await expectRows(totals, [
    ['Total revenue', revenue],
    ['Total expenses', expense],
    ['Net income', netIncome],
  ]);
}
