import { expect, type Locator, type Page } from '@playwright/test';
import { TYPE_COLOUR } from './account-type-cues';
import { reportRow } from './report-tables';
import { rangePath, TREND_PATH } from './routes';
import {
  expectNoChartOrTable,
  expectTooltipShowing,
  legendItem as seriesItem,
  rangeControls,
  trendChart,
  trendTable,
} from './trend';

export { trendChart, trendTable, trendTooltip } from './trend';

export const TREND_LINES = ['Net worth', 'Total assets', 'Total liabilities'] as const;

export type TrendLine = (typeof TREND_LINES)[number];

export const MOST_MONTHS = 600;

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const yearAndMonth = (month: string): readonly [number, number] => [
  Number(month.slice(0, 4)),
  Number(month.slice(5, 7)),
];

export const monthLabel = (month: string): string => {
  const [year, number] = yearAndMonth(month);
  return `${MONTH_NAMES[number - 1] ?? ''} ${String(year)}`;
};

export const monthsFrom = (first: string, count: number): readonly string[] => {
  const [year, number] = yearAndMonth(first);
  return Array.from({ length: count }, (_, offset) => {
    const index = year * 12 + number - 1 + offset;
    return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
};

export const trendRangePath = (from: string, to: string): string => rangePath(TREND_PATH, from, to);

export const rangeForm = (page: Page): Locator => page.getByRole('form', { name: 'Trend range', exact: true });

export const { fromMonth, toMonth, showButton, show: showTrend, expectRange } = rangeControls(rangeForm);

export const monthFields = (page: Page): Locator => page.getByRole('main').getByRole('form').getByRole('textbox');

export async function expectMonthFields(page: Page, from: string, to: string): Promise<void> {
  const fields = monthFields(page);
  await expect(fields).toHaveCount(2);
  await expect(fields.nth(0)).toHaveValue(from);
  await expect(fields.nth(1)).toHaveValue(to);
}

export type MonthField = 'From' | 'To';

const FIELD_ORDER: Readonly<Record<MonthField, number>> = { From: 0, To: 1 };

export const chooseMonth = (page: Page, field: MonthField): Locator =>
  rangeForm(page).getByRole('button', { name: 'Choose month', exact: true }).nth(FIELD_ORDER[field]);

export const gridMonth = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true });

export const legendItem = (page: Page, line: TrendLine): Locator => seriesItem(page, line);

export const nothingRecorded = (page: Page): Locator => page.getByRole('main').getByText(/nothing recorded/i);

export type TrendMonth = readonly [month: string, totalAssets: string, totalLiabilities: string, netWorth: string];

export const cash = (month: string, amount: string): TrendMonth => [month, amount, '0', amount];

export const monthCells = (page: Page, month: string): Locator =>
  reportRow(trendTable(page), monthLabel(month)).getByRole('cell');

export async function expectMonths(page: Page, months: readonly TrendMonth[]): Promise<void> {
  await expect(trendChart(page)).toBeVisible();
  const table = trendTable(page);
  await expect(table).toHaveCount(1);
  await expect(table.getByRole('columnheader')).toHaveText(['Month', 'Total assets', 'Total liabilities', 'Net worth']);
  await expect(table.getByRole('rowheader')).toHaveText(months.map(([month]) => monthLabel(month)));
  for (const [month, ...amounts] of months) {
    await expect(monthCells(page, month)).toHaveText(amounts);
  }
}

export const expectNoTrend = (
  page: Page,
  form: Locator = rangeForm(page),
  lines: readonly string[] = TREND_LINES,
): Promise<void> => expectNoChartOrTable(page, form, lines);

export async function expectRefused(page: Page): Promise<void> {
  await expect(page.getByRole('main').getByRole('alert')).toContainText(/month/i);
  await expectNoTrend(page);
}

export async function expectNothingRecorded(page: Page): Promise<void> {
  await expect(nothingRecorded(page)).toBeVisible();
  await expectNoTrend(page);
}

export const expectTooltip = (page: Page, [month, totalAssets, totalLiabilities, netWorth]: TrendMonth): Promise<void> =>
  expectTooltipShowing(page, monthLabel(month), [
    ['Net worth', netWorth],
    ['Total assets', totalAssets],
    ['Total liabilities', totalLiabilities],
  ]);

const COMPACT_TICK = /^-?\d+(?:\.\d+)?[KMB]$/;

const SCALE: Readonly<Record<string, number>> = { K: 1e3, M: 1e6, B: 1e9 };

const valueOfTick = (tick: string): number => Number(tick.slice(0, -1)) * (SCALE[tick.slice(-1)] ?? Number.NaN);

export async function topTick(page: Page): Promise<number> {
  const ticks = await trendChart(page).getByText(COMPACT_TICK).allTextContents();
  return ticks.length === 0 ? Number.NaN : Math.max(...ticks.map((tick) => valueOfTick(tick.trim())));
}

export const ACCENT_TEXT = 'rgb(11, 122, 94)';

export const LINE_COLOUR: Readonly<Record<TrendLine, string>> = {
  'Net worth': ACCENT_TEXT,
  'Total assets': TYPE_COLOUR.Assets,
  'Total liabilities': TYPE_COLOUR.Liabilities,
};

export const DASHED: Readonly<Record<TrendLine, boolean>> = {
  'Net worth': false,
  'Total assets': false,
  'Total liabilities': true,
};

export const drawnLines = (scope: Locator): Locator => scope.locator('.recharts-line-curve');

export const swatchIn = (scope: Locator): Locator => scope.locator('svg line');

export async function expectDrawnLines(lines: Locator): Promise<void> {
  await expect(lines).toHaveCount(TREND_LINES.length);
  for (const [index, line] of TREND_LINES.entries()) {
    await expect(lines.nth(index), `the ${line} line's stroke`).toHaveCSS('stroke', LINE_COLOUR[line]);
    if (DASHED[line]) {
      await expect(lines.nth(index), `the ${line} line is dashed`).not.toHaveCSS('stroke-dasharray', 'none');
      await expect(lines.nth(index), `the ${line} line is dashed`).not.toHaveCSS('stroke-dasharray', '0px');
    } else {
      await expect(lines.nth(index), `the ${line} line is solid`).toHaveCSS('stroke-dasharray', /^(none|0px?)$/);
    }
  }
}

export async function expectSwatches(swatches: (line: TrendLine) => Locator, what: string): Promise<void> {
  for (const line of TREND_LINES) {
    await expect(swatches(line), `the ${what} swatch of ${line}`).toHaveCount(1);
    await expect(swatches(line), `the ${what} swatch of ${line}`).toHaveCSS('stroke', LINE_COLOUR[line]);
  }
}
