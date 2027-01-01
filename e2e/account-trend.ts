import { expect, type Locator, type Page } from '@playwright/test';
import { accountIdsByName, idNamed, withSession } from './seeding';
import { results } from './entry-search';
import { postEntries, type MultiLineEntry, type TwoLineEntry } from './entries';
import { ENTRY_SEARCH_PATH } from './routes';
import { busySections } from './section-states';
import { BOOKS_OPEN, signIn } from './session';

export const TREND_FAULT = 'entry-search.account-trend';

export const BALANCE = /daily balance/i;

export const CHANGE = /daily change/i;

export const AMOUNT_EACH_DAY = /daily amount/i;

export const RANGE_TOO_LONG = /(10|ten) years/i;

export const SUM_TOO_LARGE = /amount can hold/i;

const ANY_KIND = /daily (balance|change|amount)/i;

const INCREASE = /increase/i;

const DECREASE = /decrease/i;

const main = (page: Page): Locator => page.getByRole('main');

export const trendPanel = (page: Page): Locator => main(page).getByRole('region', { name: ANY_KIND });

export const accountTrendChart = (page: Page): Locator => main(page).getByRole('application');

export const trendSummary = (page: Page): Locator => main(page).getByTestId('account-trend-summary');

export const accountTrendTooltip = (page: Page): Locator => main(page).getByRole('tooltip');

export const collapseButton = (page: Page, expanded: boolean): Locator =>
  trendPanel(page).getByRole('button', { expanded });

export type Searched = {
  readonly account?: string;
  readonly from: string;
  readonly to: string;
  readonly title?: string;
  readonly memo?: string;
};

export async function searchPath(page: Page, { account, from, to, title, memo }: Searched): Promise<string> {
  const id =
    account === undefined
      ? ''
      : await withSession(page, async (api) => idNamed(await accountIdsByName(api), account, 'account'));
  const query = new URLSearchParams({ from, to, account: id, title: title ?? '', memo: memo ?? '' });
  return `${ENTRY_SEARCH_PATH}?${query.toString()}`;
}

export async function openSearched(page: Page, searched: Searched): Promise<void> {
  await page.goto(await searchPath(page, searched));
  await expect(results(page)).toBeVisible();
}

export async function signInWithEntries(
  page: Page,
  entries: readonly (TwoLineEntry | MultiLineEntry)[],
  identifier?: string,
): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN, ...(identifier === undefined ? {} : { identifier }) });
  await postEntries(page, entries);
}

export type Day = readonly [day: string, amount: string];

const AMOUNTS = /[-\u2212]?\d[\d,]*/g;

const amountsIn = (text: string): readonly string[] =>
  (text.match(AMOUNTS) ?? []).map((amount) => amount.replace('\u2212', '-'));

export async function expectTooltip(page: Page, [day, amount]: Day): Promise<void> {
  const tooltip = accountTrendTooltip(page);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(day);
  await expect.poll(async () => amountsIn((await tooltip.innerText()).replace(day, ' '))).toEqual([amount]);
}

export async function expectDays(page: Page, days: readonly Day[]): Promise<void> {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) throw new Error('a trend covers at least one day');
  await expect(accountTrendChart(page)).toBeVisible();
  await accountTrendChart(page).focus();
  for (let press = 0; press < days.length; press += 1) await page.keyboard.press('ArrowLeft');
  await expectTooltip(page, first);
  for (const day of days.slice(1)) {
    await page.keyboard.press('ArrowRight');
    await expectTooltip(page, day);
  }
  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, last);
}

export type Summary = {
  readonly direction: 'up' | 'down' | 'none';
  readonly change: string;
  readonly balance?: string;
};

export async function expectSummary(page: Page, { direction, change, balance }: Summary): Promise<void> {
  const summary = trendSummary(page);
  await expect(summary).toBeVisible();
  await expect
    .poll(async () => amountsIn(await summary.innerText()))
    .toEqual(balance === undefined ? [change] : [change, balance]);
  await expect.poll(async () => INCREASE.test(await summary.ariaSnapshot())).toBe(direction === 'up');
  await expect.poll(async () => DECREASE.test(await summary.ariaSnapshot())).toBe(direction === 'down');
}

export async function expectTrend(page: Page, heading: RegExp, summary: Summary): Promise<void> {
  await expect(trendPanel(page)).toHaveAccessibleName(heading);
  await expect(accountTrendChart(page)).toBeVisible();
  await expectSummary(page, summary);
}

export async function expectNoTrend(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
  await expect(trendPanel(page)).toHaveCount(0);
  await expect(accountTrendChart(page)).toHaveCount(0);
  await expect(trendSummary(page)).toHaveCount(0);
}
