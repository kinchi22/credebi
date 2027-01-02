import { expect, type Locator, type Page } from '@playwright/test';
import { accountIdsByName, idNamed, withSession } from './seeding';
import { results } from './entry-search';
import { postEntries, type MultiLineEntry, type TwoLineEntry } from './entries';
import { ENTRY_SEARCH_PATH } from './routes';
import { busySections } from './section-states';
import { BOOKS_OPEN, signIn } from './session';
import { trendChart, trendTooltip } from './trend';

export const TREND_FAULT = 'entry-search.account-trend';

export const BALANCE = /daily balance/i;

export const CHANGE = /daily change/i;

export const REVENUE_EACH_DAY = /daily revenue/i;

export const EXPENSE_EACH_DAY = /daily expenses/i;

export const RANGE_TOO_LONG = /(10|ten) years/i;

export const SUM_TOO_LARGE = /exceeds the supported limit/i;

const ANY_KIND = /daily (balance|change|revenue|expenses)/i;

const main = (page: Page): Locator => page.getByRole('main');

export const trendPanel = (page: Page): Locator => main(page).getByRole('region', { name: ANY_KIND });

export const trendSummary = (page: Page): Locator => main(page).getByTestId('account-trend-summary');

export const collapseButton = (page: Page, expanded: boolean): Locator =>
  trendPanel(page).getByRole('button', { expanded });

export const chartPanel = (page: Page): Locator =>
  main(page).getByRole('region').filter({ has: page.getByRole('application') });

export async function expectCollapsed(page: Page): Promise<void> {
  await expect(trendPanel(page)).toBeVisible();
  await expect(collapseButton(page, false)).toBeVisible();
  await expect(trendChart(page)).toBeHidden();
  await expect(trendSummary(page)).toBeHidden();
}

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

const AMOUNTS = /(?:[-+\u2212\u2013]\s*)?\d[\d,]*/g;

export const amountsIn = (text: string): readonly string[] =>
  (text.match(AMOUNTS) ?? []).map((amount) => amount.replace(/\s/g, '').replace(/[\u2212\u2013]/, '-'));

export async function expectTooltip(page: Page, [day, amount]: Day): Promise<void> {
  const tooltip = trendTooltip(page);
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText(day);
  await expect.poll(async () => amountsIn((await tooltip.innerText()).replace(day, ' '))).toEqual([amount]);
}

export async function expectDays(page: Page, days: readonly Day[]): Promise<void> {
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) throw new Error('a trend covers at least one day');
  await expect(trendChart(page)).toBeVisible();
  await trendChart(page).focus();
  for (let press = 0; press < days.length; press += 1) await page.keyboard.press('ArrowLeft');
  await expectTooltip(page, first);
  for (const day of days.slice(1)) {
    await page.keyboard.press('ArrowRight');
    await expectTooltip(page, day);
  }
  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, last);
}

export const visibleArrows = (page: Page): Locator =>
  trendSummary(page).getByRole('img', { includeHidden: true }).filter({ visible: true });

const DIRECTION_WORDS = { up: /increase/i, down: /decrease/i } as const;

const ANY_DIRECTION = /increase|decrease/i;

const ARROW_GLYPHS = /[\u2190-\u21ff\u25b2-\u25bf\u2b06\u2b07]/;

const TOTAL_LABELS = { revenue: /total revenue/i, expenses: /total expenses/i } as const;

export type NetChange = {
  readonly direction: 'up' | 'down' | 'none';
  readonly change: string;
  readonly balance?: string;
};

export type RangeTotal = { readonly revenue: string } | { readonly expenses: string };

export type Summary = NetChange | RangeTotal;

async function expectNoDirection(page: Page): Promise<void> {
  const summary = trendSummary(page);
  await expect(visibleArrows(page)).toHaveCount(0);
  await expect(summary).not.toContainText(ARROW_GLYPHS);
  await expect.poll(() => summary.ariaSnapshot()).not.toMatch(ANY_DIRECTION);
}

export async function expectSummary(page: Page, expected: Summary): Promise<void> {
  const summary = trendSummary(page);
  await expect(summary).toBeVisible();
  if (!('direction' in expected)) {
    const [label, total] =
      'revenue' in expected ? [TOTAL_LABELS.revenue, expected.revenue] : [TOTAL_LABELS.expenses, expected.expenses];
    await expect(summary).toContainText(label);
    await expect.poll(async () => amountsIn(await summary.innerText())).toEqual([total]);
    await expectNoDirection(page);
    return;
  }
  const { direction, change, balance } = expected;
  await expect
    .poll(async () => amountsIn(await summary.innerText()))
    .toEqual(balance === undefined ? [change] : [change, balance]);
  if (direction === 'none') {
    await expectNoDirection(page);
  } else {
    await expect(visibleArrows(page)).toHaveCount(1);
    await expect.poll(() => summary.ariaSnapshot()).toMatch(DIRECTION_WORDS[direction]);
  }
}

export async function expectTrend(page: Page, heading: RegExp, summary: Summary): Promise<void> {
  await expect(trendPanel(page)).toHaveAccessibleName(heading);
  await expect(trendChart(page)).toBeVisible();
  await expectSummary(page, summary);
}

export async function expectNoTrend(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
  await expect(trendPanel(page)).toHaveCount(0);
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendSummary(page)).toHaveCount(0);
}
