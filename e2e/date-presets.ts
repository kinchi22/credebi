import { expect, type Locator, type Page } from '@playwright/test';
import { shownDay } from './day-input';
import { escaped } from './entries';
import { fromField, search, toField } from './entry-search';
import { periodFrom, periodTo, showStatement } from './income-statement';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, TREND_PATH } from './routes';
import { fromMonth, showTrend, toMonth } from './assets-and-liabilities-trend';
import { tabOf } from './tabs';

export const CATEGORIES = ['Year', 'Quarter', 'Month', 'Relative'] as const;

export type Category = (typeof CATEGORIES)[number];

export const PLUS_MINUS = '\u00B1';

export const NO_PRESET = 'Choose a period';

export async function fixToday(page: Page, day: string): Promise<void> {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
}

const PRESET_NAME = new RegExp(
  `^(?:${NO_PRESET}|\\d{4}|Q[1-4] \\d{4}|[A-Z][a-z]{2} \\d{4}|(?:Last|Next) \\d+ months?|${PLUS_MINUS}\\d+ months?)$`,
);

export const trigger = (page: Page): Locator =>
  page.getByRole('main').getByRole('button', { name: PRESET_NAME });

export const choosePeriod = trigger;

export const picker = (page: Page): Locator =>
  page.getByRole('dialog', { name: NO_PRESET, exact: true });

export const periodSheet = picker;

export const presetChoice = (scope: Page | Locator, name: string): Locator =>
  scope.getByRole('button', { name: new RegExp(`^${escaped(name)}(?![\\p{L}\\p{N}])`, 'u') });

export const yearChoices = (dialog: Locator): Locator => dialog.getByRole('button', { name: /\d{4}/ });

export const pressedChoices = (dialog: Locator): Locator => dialog.getByRole('button', { pressed: true });

export async function openPicker(page: Page): Promise<Locator> {
  await trigger(page).click();
  await expect(picker(page)).toBeVisible();
  return picker(page);
}

const yearsShown = async (dialog: Locator): Promise<number[]> =>
  (await yearChoices(dialog).allTextContents()).map((text) => Number(/\d{4}/.exec(text)?.[0]));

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

export async function choosePreset(page: Page, within: Category, name: string): Promise<void> {
  const dialog = await openPicker(page);
  await tabOf(dialog, within).click();
  await reveal(dialog, within, name);
  await presetChoice(dialog, name).click();
  await expect(dialog).toBeHidden();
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
  readonly fromField: (page: Page) => Locator;
  readonly toField: (page: Page) => Locator;
};

const queryPath = (path: string) => (from: string, to: string) => `${path}?from=${from}&to=${to}`;

export const SCREENS: readonly Screen[] = [
  {
    name: 'Entry search',
    path: ENTRY_SEARCH_PATH,
    unit: 'day',
    custom: ['2026-02-03', '2026-02-20'],
    lengths: [1, 3, 6, 12, 24, 36],
    rangePath: queryPath(ENTRY_SEARCH_PATH),
    show: (page, from, to) => search(page, { from, to }),
    fromField,
    toField,
  },
  {
    name: 'the Income statement',
    path: INCOME_STATEMENT_PATH,
    unit: 'day',
    custom: ['2026-02-03', '2026-02-20'],
    lengths: [1, 3, 6, 12, 24, 36],
    rangePath: queryPath(INCOME_STATEMENT_PATH),
    show: showStatement,
    fromField: periodFrom,
    toField: periodTo,
  },
  {
    name: 'the Assets and liabilities trend',
    path: TREND_PATH,
    unit: 'month',
    custom: ['2026-02', '2026-05'],
    lengths: [3, 6, 12, 24, 36],
    rangePath: queryPath(TREND_PATH),
    show: showTrend,
    fromField: fromMonth,
    toField: toMonth,
  },
];

export const inUnit = (screen: Screen, from: string, to: string): readonly [string, string] =>
  screen.unit === 'month' ? [from.slice(0, 7), to.slice(0, 7)] : [from, to];

export async function expectRange(page: Page, screen: Screen, from: string, to: string): Promise<void> {
  await expect(screen.fromField(page)).toHaveValue(shownDay(from));
  await expect(screen.toField(page)).toHaveValue(shownDay(to));
}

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

const pad = (value: number, width: number): string => String(value).padStart(width, '0');

const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

function plusMonths(day: string, months: number): string {
  const index = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const date = Math.min(Number(day.slice(8, 10)), daysInMonth(year, month));
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(date, 2)}`;
}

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
    const shift = (by: number): string => plusMonths(`${month}-01`, by).slice(0, 7);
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
