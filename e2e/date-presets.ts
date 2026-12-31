import { expect, type Locator, type Page } from '@playwright/test';
import { escaped } from './entries';
import { expectSearchRange, search } from './entry-search';
import { expectPeriod, showStatement } from './income-statement';
import {
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  queryOf,
  rangePath,
  TREND_PATH,
} from './routes';
import {
  expectRange as expectIncomeTrendRange,
  incomeTrendPath,
  showIncomeTrend,
} from './income-statement-trend';
import { expectRange as expectTrendRange, showTrend, trendRangePath } from './assets-and-liabilities-trend';
import { selectTab } from './tabs';

export const CATEGORIES = ['Year', 'Quarter', 'Month', 'Relative'] as const;

export type Category = (typeof CATEGORIES)[number];

export const PLUS_MINUS = '\u00B1';

export const NO_PRESET = 'Choose a period';

export const AHEAD_OF_THE_SERVER = 'Pacific/Kiritimati';

export async function fixToday(page: Page, day: string): Promise<void> {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
}

const PRESET_NAME = new RegExp(
  `^(?:${NO_PRESET}|\\d{4}|Q[1-4] \\d{4}|[A-Z][a-z]{2} \\d{4}|(?:Last|Next) \\d+ months?|${PLUS_MINUS}\\d+ months?)$`,
);

export const trigger = (page: Page): Locator =>
  page.getByRole('main').getByRole('button', { name: PRESET_NAME });

export const picker = (page: Page): Locator =>
  page.getByRole('dialog', { name: NO_PRESET, exact: true });

export const presetChoice = (scope: Page | Locator, name: string): Locator =>
  scope.getByRole('button', { name: new RegExp(`^${escaped(name)}(?![\\p{L}\\p{N}])`, 'u') });

export const yearChoices = (dialog: Locator): Locator => dialog.getByRole('button', { name: /\d{4}/ });

export const pressedChoices = (dialog: Locator): Locator => dialog.getByRole('button', { pressed: true });

type Styled = { readonly outlineStyle: string; readonly outlineWidth: string; readonly boxShadow: string };

export async function expectFocusRing(control: Locator): Promise<void> {
  await expect(control).toBeFocused();
  const shown = await control.evaluate((element: object) => {
    const { getComputedStyle } = globalThis as unknown as { readonly getComputedStyle: (element: object) => Styled };
    const style = getComputedStyle(element);
    return (style.outlineStyle !== 'none' && style.outlineWidth !== '0px') || style.boxShadow !== 'none';
  });
  expect(shown, 'a focused control shows a ring').toBe(true);
}

export async function openPicker(page: Page): Promise<Locator> {
  await trigger(page).click();
  await expect(picker(page)).toBeVisible();
  return picker(page);
}

export const yearsShown = async (dialog: Locator): Promise<number[]> => {
  const names = await Promise.all(
    (await yearChoices(dialog).all()).map(async (choice) => (await choice.getAttribute('aria-label')) ?? (await choice.textContent()) ?? ''),
  );
  return names.map((name) => Number(/\d{4}/.exec(name)?.[0]));
};

export async function reveal(dialog: Locator, within: Category, name: string): Promise<void> {
  if (within === 'Relative') return;
  const target = Number(/\d{4}/.exec(name)?.[0]);
  const back = within === 'Year' ? 'Previous' : 'Previous year';
  const forward = within === 'Year' ? 'Next' : 'Next year';
  for (let step = 0; step < 400; step += 1) {
    if ((await presetChoice(dialog, name).count()) > 0) return;
    const first = Math.min(...(await yearsShown(dialog)));
    await dialog.getByRole('button', { name: target < first ? back : forward, exact: true }).click();
  }
  throw new Error(`${name} is not reachable in the ${within} tab`);
}

export async function pickPreset(page: Page, within: Category, name: string): Promise<void> {
  const dialog = await openPicker(page);
  await selectTab(dialog, within);
  await reveal(dialog, within, name);
  await presetChoice(dialog, name).click();
  await expect(dialog).toBeHidden();
}

export async function choosePreset(page: Page, within: Category, name: string): Promise<void> {
  const before = queryOf(page).get('preset');
  await pickPreset(page, within, name);
  await expect(page).toHaveURL((url) => {
    const preset = url.searchParams.get('preset');
    return preset !== null && preset !== before;
  });
}

export type Unit = 'day' | 'month';

export type Screen = {
  readonly name: string;
  readonly path: string;
  readonly unit: Unit;
  readonly custom: readonly [from: string, to: string];
  readonly lengths: readonly number[];
  readonly rangePath: (from: string, to: string) => string;
  readonly show: (page: Page, from: string, to: string) => Promise<void>;
  readonly expectRange: (page: Page, from: string, to: string) => Promise<void>;
};

export const ENTRY_SEARCH_SCREEN: Screen = {
  name: 'Entry search',
  path: ENTRY_SEARCH_PATH,
  unit: 'day',
  custom: ['2026-02-03', '2026-02-20'],
  lengths: [1, 3, 6, 12, 24, 36],
  rangePath: (from, to) => rangePath(ENTRY_SEARCH_PATH, from, to),
  show: (page, from, to) => search(page, { from, to }),
  expectRange: expectSearchRange,
};

export const INCOME_STATEMENT_SCREEN: Screen = {
  name: 'the Income statement',
  path: INCOME_STATEMENT_PATH,
  unit: 'day',
  custom: ['2026-02-03', '2026-02-20'],
  lengths: [1, 3, 6, 12, 24, 36],
  rangePath: (from, to) => rangePath(INCOME_STATEMENT_PATH, from, to),
  show: showStatement,
  expectRange: expectPeriod,
};

export const TREND_SCREEN: Screen = {
  name: 'the Assets and liabilities trend',
  path: TREND_PATH,
  unit: 'month',
  custom: ['2026-02', '2026-05'],
  lengths: [3, 6, 12, 24, 36],
  rangePath: trendRangePath,
  show: showTrend,
  expectRange: expectTrendRange,
};

export const INCOME_TREND_SCREEN: Screen = {
  name: 'the Income statement trend',
  path: INCOME_STATEMENT_TREND_PATH,
  unit: 'month',
  custom: ['2026-02', '2026-05'],
  lengths: [3, 6, 12, 24, 36],
  rangePath: (from, to) => incomeTrendPath(from, to),
  show: showIncomeTrend,
  expectRange: expectIncomeTrendRange,
};

export const SCREENS: readonly Screen[] = [
  ENTRY_SEARCH_SCREEN,
  INCOME_STATEMENT_SCREEN,
  INCOME_TREND_SCREEN,
  TREND_SCREEN,
];

export function screenAfter(screen: Screen): Screen {
  const next = SCREENS[(SCREENS.indexOf(screen) + 1) % SCREENS.length];
  if (next === undefined) throw new Error(`${screen.name} is not one of the screens`);
  return next;
}

export const inUnit = (screen: Pick<Screen, 'unit'>, from: string, to: string): readonly [string, string] =>
  screen.unit === 'month' ? [from.slice(0, 7), to.slice(0, 7)] : [from, to];

export const expectRange = (page: Page, screen: Screen, from: string, to: string): Promise<void> =>
  screen.expectRange(page, from, to);

export async function startAt(
  page: Page,
  screen: Screen,
  today: string,
  range: readonly [string, string] = screen.custom,
): Promise<void> {
  await fixToday(page, today);
  await page.goto(screen.rangePath(range[0], range[1]));
  await expectRange(page, screen, range[0], range[1]);
}

function plusMonths(day: string, months: number): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7)) - 1 + months;
  const lastDate = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(Number(day.slice(8, 10)), lastDate))).toISOString().slice(0, 10);
}

const shiftMonth = (month: string, by: number): string =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 7);

function plusDays(day: string, days: number): string {
  const moved = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + days));
  return moved.toISOString().slice(0, 10);
}

export type Direction = 'Last' | 'Around' | 'Next';

export const DIRECTIONS: readonly Direction[] = ['Last', 'Around', 'Next'];

export function relativeName(direction: Direction, months: number): string {
  const unit = months === 1 ? 'month' : 'months';
  if (direction === 'Around') return `${PLUS_MINUS}${String(months)} ${unit}`;
  return `${direction} ${String(months)} ${unit}`;
}

export function relativeRange(screen: Screen, today: string, direction: Direction, months: number): readonly [string, string] {
  if (screen.unit === 'month') {
    const month = today.slice(0, 7);
    const shift = (by: number): string => shiftMonth(month, by);
    if (direction === 'Last') return [shift(1 - months), month];
    if (direction === 'Next') return [month, shift(months - 1)];
    return [shift(-months), shift(months)];
  }
  const last = plusDays(plusMonths(today, -months), 1);
  const next = plusDays(plusMonths(today, months), -1);
  if (direction === 'Last') return [last, today];
  if (direction === 'Next') return [today, next];
  return [last, next];
}

export function watchRequests(page: Page, path: string): () => number {
  let count = 0;
  page.on('request', (request) => {
    const prefetched = request.headers()['next-router-prefetch'] !== undefined;
    if (!prefetched && (new URL(request.url()).pathname === path || request.method() === 'POST')) count += 1;
  });
  return () => count;
}
