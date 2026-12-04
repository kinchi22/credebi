import { expect, test, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { activeUntil, BOOKS_OPEN, openAdd } from './accounts';
import { fixToday } from './date-presets';
import { chooseDateOf, frameOf } from './day-input';
import { dayPicker, previousMonth } from './day-picker';
import { toField } from './entry-search';
import { periodTo } from './income-statement';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { viewportOf, waitFrames, WIDE } from './viewport';

const TODAY = '2026-09-15';

const GAP = 6;

const TOLERANCE = 1;

const NARROW_WIDE: ViewportSize = { width: 720, height: WIDE.height };

const TALL_WIDE: ViewportSize = { width: WIDE.width, height: 900 };

type Place = {
  readonly name: string;
  readonly path: string;
  readonly field: (page: Page) => Locator;
};

const PLACES: readonly Place[] = [
  { name: 'Entry search To', path: ENTRY_SEARCH_PATH, field: toField },
  { name: 'Income statement To', path: INCOME_STATEMENT_PATH, field: periodTo },
];

async function openPickerOf(page: Page, field: Locator): Promise<void> {
  await chooseDateOf(field).click();
  await expect(previousMonth(page)).toBeVisible();
  await waitFrames(page, 10);
}

async function expectWhollyInViewport(page: Page): Promise<void> {
  const box = await frameOf(dayPicker(page));
  const { width, height } = viewportOf(page);
  expect(box.x, 'the picker starts inside the left edge of the viewport').toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `the picker ends inside the right edge of the ${String(width)}px viewport`).toBeLessThanOrEqual(width + TOLERANCE);
  expect(box.y, 'the picker starts inside the top of the viewport').toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, `the picker ends inside the foot of the ${String(height)}px viewport`).toBeLessThanOrEqual(height + TOLERANCE);
}

async function expectTopSixUnder(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await frameOf(dayPicker(page));
  expect(
    Math.abs(box.y - (frame.y + frame.height + GAP)),
    `the picker's top ${String(box.y)} is ${String(GAP)}px under the field's bottom ${String(frame.y + frame.height)}`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function expectLeftEdgesAligned(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await frameOf(dayPicker(page));
  expect(Math.abs(box.x - frame.x), `the picker's left edge ${String(box.x)} is the field's ${String(frame.x)}`).toBeLessThanOrEqual(TOLERANCE);
}

async function expectRightEdgesAligned(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await frameOf(dayPicker(page));
  expect(
    Math.abs(box.x + box.width - (frame.x + frame.width)),
    `the picker's right edge ${String(box.x + box.width)} is the field's ${String(frame.x + frame.width)}`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const { width } = viewportOf(page);
  expect(Number(await page.evaluate('document.documentElement.scrollWidth'))).toBeLessThanOrEqual(width);
}

type Scrolling = {
  readonly scrollWidth: number;
  readonly scrollHeight: number;
  readonly scrollLeft: number;
  readonly scrollTop: number;
  readonly clientWidth: number;
  readonly clientHeight: number;
};

const scrollState = (dialog: Locator): Promise<Scrolling> =>
  dialog.evaluate((node) => {
    const { scrollWidth, scrollHeight, scrollLeft, scrollTop, clientWidth, clientHeight } = node as unknown as Scrolling;
    return { scrollWidth, scrollHeight, scrollLeft, scrollTop, clientWidth, clientHeight };
  });

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await fixToday(page, TODAY);
});

for (const place of PLACES) {
  test.describe(place.name, () => {
    test('opens its day picker wholly inside the viewport at 720px, right edges aligned and 6px under the field, with no sideways scroll', async ({ page }) => {
      await page.setViewportSize(NARROW_WIDE);
      await page.goto(place.path);
      const field = place.field(page);

      await openPickerOf(page, field);

      await expectWhollyInViewport(page);
      await expectRightEdgesAligned(page, field);
      await expectTopSixUnder(page, field);
      await expectNoSidewaysScroll(page);
    });

    test('opens its day picker with left edges aligned and 6px under the field at 1280px', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await page.goto(place.path);
      const field = place.field(page);

      await openPickerOf(page, field);

      await expectLeftEdgesAligned(page, field);
      await expectTopSixUnder(page, field);
      await expectWhollyInViewport(page);
    });

    test('keeps the open day picker wholly inside the viewport and right edges aligned when resized from 1280px to 720px', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await page.goto(place.path);
      const field = place.field(page);
      await openPickerOf(page, field);

      await page.setViewportSize(NARROW_WIDE);
      await waitFrames(page, 10);

      await expect(previousMonth(page)).toBeVisible();
      await expectWhollyInViewport(page);
      await expectRightEdgesAligned(page, field);
      await expectNoSidewaysScroll(page);
    });
  });
}

test('shows the Add account Active until day picker whole over the dialog, which neither scrolls nor resizes', async ({ page }) => {
  await page.setViewportSize(TALL_WIDE);
  await page.goto(SETTINGS_PATH);
  const dialog = await openAdd(page, 'Assets', 'account');
  const field = activeUntil(dialog);
  const before = await scrollState(dialog);

  await openPickerOf(page, field);

  await expectWhollyInViewport(page);
  await expectTopSixUnder(page, field);
  expect(await scrollState(dialog), 'the dialog keeps its size and scroll position while the picker is open').toEqual(before);
});
