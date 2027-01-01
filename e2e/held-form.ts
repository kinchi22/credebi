import { expect, type Locator, type Page } from '@playwright/test';
import {
  FRAME_MS,
  FRAMES_OF_SLACK,
  frameTimes,
  INDICATOR_LATEST_MS,
  indicatorLooks,
  iconShowing,
  indicatorShowing,
  loadingStatus,
  SHOWN_AFTER_MS,
  statusesInsideInert,
  typeWhereClicked,
  type FrameTimes,
} from './hydration';
import { loadingIndicator } from './loading-indicator';

export type HeldForm = {
  readonly formName: string;
  readonly form: (page: Page) => Locator;
  readonly typed: (page: Page) => readonly Locator[];
  readonly dates: (page: Page) => readonly Locator[];
  readonly defaultDates: readonly string[];
  readonly submit: (page: Page) => Locator;
  readonly requiredFieldBlocksSubmit: boolean;
};

export const EARLIEST_MS = SHOWN_AFTER_MS - FRAMES_OF_SLACK * FRAME_MS;

const valuesOf = (fields: readonly Locator[]): Promise<string[]> =>
  Promise.all(fields.map((field) => field.inputValue()));

async function expectNoFocusByTab(page: Page, form: Locator): Promise<void> {
  for (let press = 0; press < 60; press += 1) {
    await page.keyboard.press('Tab');
    await expect(form.locator(':focus')).toHaveCount(0);
  }
}

export async function expectNoInputWhileHeld(page: Page, held: HeldForm): Promise<string[]> {
  const form = held.form(page);
  const typed = held.typed(page);
  const fields = [...typed, ...held.dates(page)];
  const before = await valuesOf(fields);

  for (const field of fields) {
    await expect(field).toBeVisible();
    await typeWhereClicked(page, field, 'typed too early');
    await expect(field).not.toBeFocused();
  }
  for (const field of typed) await field.fill('filled too early');
  await expectNoFocusByTab(page, form);

  expect(await valuesOf(fields)).toEqual(before);
  return valuesOf(typed);
}

export async function expectFieldsOnceHydrated(
  page: Page,
  held: HeldForm,
  typedBefore: readonly string[],
): Promise<void> {
  const dates = held.dates(page);
  await expect(loadingIndicator(page)).toHaveCount(0);
  for (const [index, field] of dates.entries()) await expect(field).toHaveValue(held.defaultDates[index] ?? '');
  expect(await valuesOf(held.typed(page))).toEqual(typedBefore);
}

function timingOf(times: FrameTimes): number {
  expect(times.formShown).not.toBeNull();
  expect(times.indicatorVisible).not.toBeNull();
  return (times.indicatorVisible ?? 0) - (times.formShown ?? 0);
}

const delayAtLeast = (times: FrameTimes): number => (times.indicatorVisible ?? 0) - (times.formNotShown ?? 0);

const diagnosticsOf = (times: FrameTimes): string => `frame times in ms: ${JSON.stringify(times)}`;

export async function expectIndicatorAfterTheDelay(page: Page): Promise<void> {
  await expect.poll(async () => (await frameTimes(page)).indicatorVisible, { timeout: 10000 }).not.toBeNull();
  const times = await frameTimes(page);
  expect(delayAtLeast(times), diagnosticsOf(times)).toBeGreaterThanOrEqual(EARLIEST_MS);
  expect(timingOf(times), diagnosticsOf(times)).toBeLessThanOrEqual(INDICATOR_LATEST_MS);
}

export async function expectOneIndicatorOverTheForm(page: Page, held: HeldForm): Promise<void> {
  await expect(loadingIndicator(page)).toHaveCount(1);
  await expect(loadingStatus(page)).toHaveCount(1);
  expect(await statusesInsideInert(page)).toBe(0);

  const layer = await loadingIndicator(page).boundingBox();
  const covered = await held.form(page).boundingBox();
  expect(layer).not.toBeNull();
  expect(covered).not.toBeNull();
  if (layer === null || covered === null) return;
  expect(layer.x).toBeLessThanOrEqual(covered.x + 1);
  expect(layer.y).toBeLessThanOrEqual(covered.y + 1);
  expect(layer.x + layer.width).toBeGreaterThanOrEqual(covered.x + covered.width - 1);
  expect(layer.y + layer.height).toBeGreaterThanOrEqual(covered.y + covered.height - 1);
}

export async function expectNotSubmittedWhileHeld(
  page: Page,
  held: HeldForm,
  release: () => Promise<void>,
): Promise<void> {
  const navigations: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest()) navigations.push(request.url());
  });
  if (held.requiredFieldBlocksSubmit) await page.evaluate("document.querySelectorAll('form').forEach((each) => { each.noValidate = true; })");

  await held.submit(page).click({ force: true });
  await release();
  await expect(loadingIndicator(page)).toHaveCount(0);
  await page.waitForLoadState('networkidle');

  expect(navigations).toEqual([]);
}

export async function expectTypedTextStaysOnceHydrated(page: Page, held: HeldForm): Promise<void> {
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
  for (const field of held.typed(page)) {
    await field.fill('typed after hydration');
    await expect(field).toHaveValue('typed after hydration');
  }
}

export async function looksOver(page: Page): Promise<Set<string>> {
  const seen = new Set<string>();
  for (let sample = 0; sample < 8; sample += 1) {
    seen.add(await indicatorLooks(page));
    await page.waitForTimeout(75);
  }
  return seen;
}

export async function expectStillIconShowing(page: Page): Promise<void> {
  expect(await indicatorShowing(page)).toBe(true);
  expect(await iconShowing(page)).toBe(true);
  expect((await looksOver(page)).size).toBe(1);
  expect(await iconShowing(page)).toBe(true);
}

export function expectNoFlash(times: FrameTimes): void {
  expect(times.formShown).not.toBeNull();
  if (times.indicatorVisible !== null) expect(delayAtLeast(times), diagnosticsOf(times)).toBeGreaterThanOrEqual(EARLIEST_MS);
}
