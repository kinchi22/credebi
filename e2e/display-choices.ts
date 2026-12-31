import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { reportTable } from './assets-and-liabilities';
import { legendItem, trendRangePath } from './assets-and-liabilities-trend';
import { budgetPath, budgetTable, IN_JUNE, JULY, JUNE } from './budget';
import { intoCash, postEntries } from './entries';
import { earned as intoRevenue, statementTable } from './income-statement';
import { incomeTrendPath, legendItem as incomeLegendItem } from './income-statement-trend';
import {
  answeredServerAction,
  ASSETS_AND_LIABILITIES_PATH,
  INCOME_STATEMENT_PATH,
  rangePath,
} from './routes';
import { linkTo, sidebar } from './sidebar';

export const JUNE_PERIOD = [`${JUNE}-01`, `${JUNE}-30`] as const;

export const JUNE_STATEMENT = rangePath(INCOME_STATEMENT_PATH, ...JUNE_PERIOD);

export const MAY_PERIOD = ['2026-05-01', '2026-05-31'] as const;

export const LIVING_EXPENSES = 'Living expenses';

export const statementExpenses = (page: Page): Locator => statementTable(page, 'Expenses');

export const budgetExpenses = (page: Page): Locator => budgetTable(page, 'Expenses');

const assets = (page: Page): Locator => reportTable(page, 'Assets');

export const COLLAPSIBLE_REPORTS = [
  ['the Income statement', JUNE_STATEMENT, statementExpenses, LIVING_EXPENSES],
  ['Assets and liabilities', `${ASSETS_AND_LIABILITIES_PATH}?date=${JUNE_PERIOD[1]}`, assets, 'Cash and deposits'],
  ['the Budget page', budgetPath(JUNE), budgetExpenses, LIVING_EXPENSES],
] as const;

export const TREND_OF_JUNE_AND_JULY = trendRangePath(JUNE, JULY);

export async function awaitingSave(page: Page, toggle: () => Promise<void>): Promise<void> {
  const answered = answeredServerAction(page);
  await toggle();
  await answered;
}

export async function openTrendWithNetWorthShown(page: Page): Promise<Locator> {
  await postEntries(page, [intoCash(IN_JUNE, `Paid in ${randomUUID()}`, '1000')]);
  await page.goto(TREND_OF_JUNE_AND_JULY);
  const netWorth = legendItem(page, 'Net worth');
  await expect(netWorth).toHaveAttribute('aria-pressed', 'true');
  return netWorth;
}

export const INCOME_TREND_OF_JUNE_AND_JULY = incomeTrendPath(JUNE, JULY);

export async function openIncomeTrendWithRevenueShown(page: Page): Promise<Locator> {
  await postEntries(page, [intoRevenue(IN_JUNE, `Paid ${randomUUID()}`, '1000')]);
  await page.goto(INCOME_TREND_OF_JUNE_AND_JULY);
  const revenue = incomeLegendItem(page, 'Total revenue');
  await expect(revenue).toHaveAttribute('aria-pressed', 'true');
  return revenue;
}

export const TREND_CHOICES = [
  ['the Assets and liabilities trend', TREND_OF_JUNE_AND_JULY, openTrendWithNetWorthShown],
  ['the Income statement trend', INCOME_TREND_OF_JUNE_AND_JULY, openIncomeTrendWithRevenueShown],
] as const;

export async function hideLine(line: Locator): Promise<void> {
  await line.click();
  await expect(line).toHaveAttribute('aria-pressed', 'false');
}

export async function followSidebarLink(page: Page, path: string): Promise<void> {
  await linkTo(sidebar(page), path).click();
  await expect(page).toHaveURL(path);
}

export async function goBackTo(page: Page, path: string): Promise<void> {
  await page.goBack();
  await expect(page).toHaveURL(path);
}
