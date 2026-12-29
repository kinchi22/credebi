import { expect, type Locator, type Page } from '@playwright/test';
import { bottom, boxOf, type Box } from './accounts';
import { reportDate, reportDateForm } from './assets-and-liabilities';
import { gridMonth } from './assets-and-liabilities-trend';
import { fixToday } from './date-presets';
import { chooseDate, frameOf } from './day-input';
import { type Language } from './language';
import { ASSETS_AND_LIABILITIES_PATH } from './routes';
import { viewportOf, waitFrames } from './viewport';

export const SURFACE_CHOSEN = 'rgb(219, 243, 235)';

export const TODAY = '2026-09-15';

export const LANGUAGES = ['en', 'ko', 'ja'] as const;

export const SHEET_TOLERANCE = 2;

export const REPORT_WITHOUT_QUERY = /\/assets-and-liabilities$/;

export const previousMonth = (page: Page): Locator =>
  page.getByRole('button', { name: 'Previous month', exact: true });

export const nextMonth = (page: Page): Locator => page.getByRole('button', { name: 'Next month', exact: true });

export const dayPicker = (page: Page): Locator =>
  page.locator('*').filter({ has: previousMonth(page) }).filter({ has: nextMonth(page) }).last();

export const dayCell = (page: Page, day: number): Locator =>
  dayPicker(page)
    .getByRole('button')
    .filter({ hasText: new RegExp(`^${String(day)}$`) });

export const dayCells = (page: Page): Locator =>
  dayPicker(page)
    .getByRole('button')
    .filter({ hasText: /^\d{1,2}$/ });

export const monthHeading = (page: Page, month: string): Locator =>
  dayPicker(page).getByRole('button').filter({ hasText: month });

export const todayButton = (page: Page, name = 'Today'): Locator =>
  page.getByRole('button', { name, exact: true });

export const pickerSheet = (page: Page): Locator => page.getByRole('dialog', { name: 'Choose date', exact: true });

export async function expectPickerOn(page: Page, month: string, focusedDay: number): Promise<void> {
  await expect(monthHeading(page, month)).toBeVisible();
  await expect(dayCell(page, focusedDay)).toBeFocused();
}

export async function expectPickerClosed(page: Page): Promise<void> {
  await expect(previousMonth(page)).toHaveCount(0);
  await expect(nextMonth(page)).toHaveCount(0);
  await expect(gridMonth(page, 'Jan 2026')).toHaveCount(0);
}

export async function openReport(page: Page, day?: string): Promise<void> {
  await fixToday(page, TODAY);
  await page.goto(ASSETS_AND_LIABILITIES_PATH);
  await expect(reportDateForm(page)).toBeVisible();
  if (day !== undefined) await reportDate(page).fill(day);
}

export async function openPicker(page: Page): Promise<void> {
  await chooseDate(reportDateForm(page)).click();
  await expect(previousMonth(page)).toBeVisible();
}

export async function expectWhollyInViewport(page: Page): Promise<void> {
  const box = await frameOf(dayPicker(page));
  const { width, height } = viewportOf(page);
  expect(box.x, 'the picker starts inside the left edge of the viewport').toBeGreaterThanOrEqual(-STILL_TOLERANCE);
  expect(box.x + box.width, `the picker ends inside the right edge of the ${String(width)}px viewport`).toBeLessThanOrEqual(width + STILL_TOLERANCE);
  expect(box.y, 'the picker starts inside the top of the viewport').toBeGreaterThanOrEqual(-STILL_TOLERANCE);
  expect(box.y + box.height, `the picker ends inside the foot of the ${String(height)}px viewport`).toBeLessThanOrEqual(height + STILL_TOLERANCE);
}

export async function weekdayHeaders(page: Page, firstWeekday: string): Promise<readonly string[]> {
  const picker = page
    .locator('*')
    .filter({ has: page.getByText(firstWeekday, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: /^28$/ }) })
    .last();
  await expect(picker).toBeVisible();
  const names = picker.getByText(/^\p{L}+$/u);
  const shown = await names.count();
  const headers = await Promise.all(
    Array.from({ length: shown }, async (_, index) => ({
      text: (await names.nth(index).textContent()) ?? '',
      x: (await names.nth(index).boundingBox())?.x ?? Number.NaN,
    })),
  );
  return headers.sort((first, second) => first.x - second.x).map(({ text }) => text.trim());
}

const named = (points: readonly number[]): readonly string[] => points.map((point) => String.fromCodePoint(point));

export const SUNDAY_FIRST: Readonly<Record<Language, readonly string[]>> = {
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  ko: named([0xc77c, 0xc6d4, 0xd654, 0xc218, 0xbaa9, 0xae08, 0xd1a0]),
  ja: named([0x65e5, 0x6708, 0x706b, 0x6c34, 0x6728, 0x91d1, 0x571f]),
};

const STILL_TOLERANCE = 1;

const MONTH_BUTTONS = [
  { name: 'Previous month', locate: previousMonth },
  { name: 'Next month', locate: nextMonth },
] as const;

type Control = { readonly name: string; readonly locate: (page: Page) => Locator };

const placesOf = (page: Page, controls: readonly Control[]): Promise<readonly Box[]> =>
  Promise.all(controls.map(({ name, locate }) => boxOf(locate(page), name)));

async function expectStayThroughMonths(
  page: Page,
  controls: readonly Control[],
  from: string,
  months: readonly string[],
): Promise<void> {
  await expect(monthHeading(page, from)).toBeVisible();
  await waitFrames(page, 10);
  const first = await placesOf(page, controls);
  const steps = [
    ...months.map((month) => ({ month, press: nextMonth })),
    ...[...months.slice(0, -1).reverse(), from].map((month) => ({ month, press: previousMonth })),
  ];
  for (const { month, press } of steps) {
    await press(page).click();
    await expect(monthHeading(page, month)).toBeVisible();
    await waitFrames(page, 10);
    const now = await placesOf(page, controls);
    for (const [index, { name }] of controls.entries()) {
      for (const edge of ['x', 'y', 'width', 'height'] as const) {
        expect(
          Math.abs((now[index]?.[edge] ?? Number.NaN) - (first[index]?.[edge] ?? Number.NaN)),
          `${name}'s ${edge} on ${month} is where it was on ${from}`,
        ).toBeLessThanOrEqual(STILL_TOLERANCE);
      }
    }
  }
}

export const expectMonthButtonsStayThroughMonths = (page: Page, from: string, months: readonly string[]): Promise<void> =>
  expectStayThroughMonths(
    page,
    MONTH_BUTTONS.map(({ name, locate }) => ({ name: `the ${name} button`, locate })),
    from,
    months,
  );

export const expectTodayStaysThroughMonths = (page: Page, from: string, months: readonly string[]): Promise<void> =>
  expectStayThroughMonths(page, [{ name: 'Today', locate: (shown) => todayButton(shown) }], from, months);

export async function expectTodayUnderTheDays(page: Page, days: number): Promise<void> {
  await expect(dayCells(page)).toHaveCount(days);
  const today = await boxOf(todayButton(page), 'Today');
  for (const day of await dayCells(page).all()) {
    expect(bottom(await boxOf(day, 'a day cell'))).toBeLessThanOrEqual(today.y + STILL_TOLERANCE);
  }
}

export async function expectTodayAsWideAsTheGrid(page: Page): Promise<void> {
  const grid = await boxOf(dayPicker(page), 'the day grid');
  const today = await boxOf(todayButton(page), 'Today');
  expect(Math.abs(today.width - grid.width)).toBeLessThanOrEqual(SHEET_TOLERANCE);
}
