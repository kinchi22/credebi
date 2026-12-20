import { expect, type Locator, type Page } from '@playwright/test';
import { gridMonth } from './assets-and-liabilities-trend';
import { type Language } from './language';
import { waitFrames } from './viewport';

export const SURFACE_CHOSEN = 'rgb(219, 243, 235)';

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

type Place = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

async function buttonPlaces(page: Page): Promise<readonly Place[]> {
  const places = await Promise.all(
    [previousMonth(page), nextMonth(page)].map(async (button) => {
      const box = await button.boundingBox();
      if (box === null) throw new Error('the month button must be on screen');
      return box;
    }),
  );
  return places;
}

export async function expectMonthButtonsStayThroughMonths(page: Page, from: string, months: readonly string[]): Promise<void> {
  await expect(monthHeading(page, from)).toBeVisible();
  await waitFrames(page, 10);
  const first = await buttonPlaces(page);
  const steps = [
    ...months.map((month) => ({ month, press: nextMonth })),
    ...[...months.slice(0, -1).reverse(), from].map((month) => ({ month, press: previousMonth })),
  ];
  for (const { month, press } of steps) {
    await press(page).click();
    await expect(monthHeading(page, month)).toBeVisible();
    await waitFrames(page, 10);
    const now = await buttonPlaces(page);
    for (const [index, name] of ['Previous month', 'Next month'].entries()) {
      for (const edge of ['x', 'y', 'width', 'height'] as const) {
        expect(
          Math.abs((now[index]?.[edge] ?? Number.NaN) - (first[index]?.[edge] ?? Number.NaN)),
          `the ${name} button's ${edge} on ${month} is where it was on ${from}`,
        ).toBeLessThanOrEqual(STILL_TOLERANCE);
      }
    }
  }
}
