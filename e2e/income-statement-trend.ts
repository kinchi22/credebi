import { expect, type Locator, type Page } from '@playwright/test';
import { monthLabel, monthsFrom } from './assets-and-liabilities-trend';
import { statementTable } from './income-statement';
import { expectRows, reportRow } from './report-tables';
import {
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  queryOf,
  rangePath,
  withQuery,
} from './routes';
import { tryAgain } from './section-states';
import {
  expectNoChartOrTable,
  expectTooltipShowing,
  rangeControls,
  trendChart,
  trendTable,
} from './trend';

export { legendItem, trendChart, trendTable, trendTooltip } from './trend';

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

export const { fromMonth, toMonth, showButton, show: showIncomeTrend, expectRange } = rangeControls(trendForm);

export const unitChoices = (page: Page): Locator => trendForm(page).getByRole('radio');

export const unitChoice = (page: Page, unit: TrendUnit): Locator =>
  trendForm(page).getByRole('radio', { name: UNIT_NAMES[unit], exact: true });

export async function expectUnit(page: Page, unit: TrendUnit): Promise<void> {
  await expect(unitChoice(page, unit)).toBeChecked();
  await expect.poll(() => queryOf(page).getAll('unit')).toEqual([unit]);
}

export async function chooseUnit(page: Page, unit: TrendUnit): Promise<void> {
  await unitChoice(page, unit).check();
  await expect(page).toHaveURL(withQuery(INCOME_STATEMENT_TREND_PATH, { unit }));
}

export const nothingInRange = (page: Page): Locator => page.getByRole('main').getByText(/no revenue or expense/i);

export type Amounts = readonly [revenue: string, expense: string, netIncome: string];

export type Period = readonly [name: string, revenue: string, expense: string, netIncome: string];

export const NOTHING: Amounts = ['0', '0', '0'];

export const period = (name: string, amounts: Amounts = NOTHING): Period => [name, ...amounts];

export const revenueOnly = (amount: string): Amounts => [amount, '0', amount];

export const monthPeriods = (from: string, count: number, amounts: Readonly<Record<string, Amounts>>): Period[] =>
  monthsFrom(from, count).map((month) => period(monthLabel(month), amounts[month]));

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

export const expectNoReport = (
  page: Page,
  form: Locator = trendForm(page),
  series: readonly string[] = SERIES,
): Promise<void> => expectNoChartOrTable(page, form, series);

export async function expectNothingInRange(page: Page): Promise<void> {
  await expect(nothingInRange(page)).toBeVisible();
  await expectNoReport(page);
}

export async function expectRefused(page: Page, explaining: RegExp): Promise<void> {
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText(explaining);
  await expect(tryAgain(page)).toHaveCount(0);
  await expectNoReport(page);
}

export const expectTooltip = (page: Page, [name, ...amounts]: Period): Promise<void> =>
  expectTooltipShowing(
    page,
    name,
    SERIES.map((series, index) => [series, amounts[index] ?? ''] as const),
  );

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
