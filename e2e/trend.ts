import { expect, type Locator, type Page } from '@playwright/test';
import { shownDay } from './day-input';
import { escaped } from './entries';
import { reportTables } from './report-tables';
import { submitAndAwaitQuery } from './routes';

type FieldOf = (page: Page) => Locator;

type FillRange = (page: Page, from: string, to: string) => Promise<void>;

export type RangeControls = {
  readonly fromMonth: FieldOf;
  readonly toMonth: FieldOf;
  readonly showButton: FieldOf;
  readonly show: FillRange;
  readonly expectRange: FillRange;
};

export type SeriesToggles<Series extends string> = {
  readonly expectShown: (page: Page, shown: readonly Series[]) => Promise<void>;
  readonly allBut: (...hidden: readonly Series[]) => readonly Series[];
};

export const trendChart = (page: Page): Locator => page.getByRole('main').getByRole('application');

export const trendTable = reportTables;

export const legendItem = (page: Page, series: string): Locator =>
  page.getByRole('main').getByRole('button', { name: series, exact: true });

export const trendTooltip = (page: Page): Locator => page.getByRole('main').getByRole('tooltip');

export function rangeControls(form: FieldOf): RangeControls {
  const fromMonth = (page: Page): Locator => form(page).getByLabel('From month', { exact: true });
  const toMonth = (page: Page): Locator => form(page).getByLabel('To month', { exact: true });
  const showButton = (page: Page): Locator => form(page).getByRole('button', { name: 'Show', exact: true });
  const show = async (page: Page, from: string, to: string): Promise<void> => {
    await expect(form(page)).toBeVisible();
    await fromMonth(page).fill(from);
    await toMonth(page).fill(to);
    await submitAndAwaitQuery(page, form(page), showButton(page));
  };
  const expectRange = async (page: Page, from: string, to: string): Promise<void> => {
    await expect(fromMonth(page)).toHaveValue(shownDay(from));
    await expect(toMonth(page)).toHaveValue(shownDay(to));
  };
  return { fromMonth, toMonth, showButton, show, expectRange };
}

export async function expectNoChartOrTable(page: Page, form: Locator, series: readonly string[]): Promise<void> {
  await expect(form).toBeVisible();
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendTable(page)).toHaveCount(0);
  for (const name of series) {
    await expect(legendItem(page, name)).toHaveCount(0);
  }
}

const shownValue = (series: string, amount: string): RegExp =>
  new RegExp(`${escaped(series)}\\s*${escaped(amount)}(?![\\d,.])`);

export async function expectTooltipShowing(
  page: Page,
  title: string,
  values: readonly (readonly [series: string, amount: string])[],
): Promise<void> {
  const tooltip = trendTooltip(page);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(title);
  for (const [series, amount] of values) {
    await expect(tooltip).toContainText(shownValue(series, amount));
  }
}

export function seriesToggles<Series extends string>(all: readonly Series[]): SeriesToggles<Series> {
  const expectShown = async (page: Page, shown: readonly Series[]): Promise<void> => {
    for (const series of all) {
      await expect(legendItem(page, series)).toHaveAttribute('aria-pressed', String(shown.includes(series)));
    }
  };
  const allBut = (...hidden: readonly Series[]): readonly Series[] => all.filter((series) => !hidden.includes(series));
  return { expectShown, allBut };
}
