import { expect, test, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { activeUntil, BOOKS_OPEN, bottom, openAdd } from './accounts';
import { fixToday } from './date-presets';
import { chooseDateOf, frameOf, shownDay } from './day-input';
import { dayCell, dayPicker, previousMonth } from './day-picker';
import { fromField, toField } from './entry-search';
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
  expect(box.x, 'the picker starts inside the left edge of the viewport').toBeGreaterThanOrEqual(-TOLERANCE);
  expect(box.x + box.width, `the picker ends inside the right edge of the ${String(width)}px viewport`).toBeLessThanOrEqual(width + TOLERANCE);
  expect(box.y, 'the picker starts inside the top of the viewport').toBeGreaterThanOrEqual(-TOLERANCE);
  expect(box.y + box.height, `the picker ends inside the foot of the ${String(height)}px viewport`).toBeLessThanOrEqual(height + TOLERANCE);
}

async function expectSixUnder(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await frameOf(dayPicker(page));
  expect(
    Math.abs(box.y - (bottom(frame) + GAP)),
    `the picker's top ${String(box.y)} is ${String(GAP)}px under the field's bottom ${String(bottom(frame))}`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function expectEdgesAligned(page: Page, field: Locator, edge: 'left' | 'right'): Promise<void> {
  const frame = await frameOf(field);
  const box = await frameOf(dayPicker(page));
  const picker = edge === 'left' ? box.x : box.x + box.width;
  const fields = edge === 'left' ? frame.x : frame.x + frame.width;
  expect(Math.abs(picker - fields), `the picker's ${edge} edge ${String(picker)} is the field's ${String(fields)}`).toBeLessThanOrEqual(TOLERANCE);
}

const widthOfPicker = async (page: Page): Promise<number> => (await frameOf(dayPicker(page))).width;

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
      await expectEdgesAligned(page, field, 'right');
      await expectSixUnder(page, field);
      await expectNoSidewaysScroll(page);
    });

    test('opens its day picker with left edges aligned and 6px under the field at 1280px', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await page.goto(place.path);
      const field = place.field(page);

      await openPickerOf(page, field);

      await expectEdgesAligned(page, field, 'left');
      await expectSixUnder(page, field);
      await expectWhollyInViewport(page);
    });

    test('keeps the open day picker wholly inside the viewport and right edges aligned when resized from 1280px to 720px', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await page.goto(place.path);
      const field = place.field(page);
      await openPickerOf(page, field);
      const widthAtWide = await widthOfPicker(page);

      await page.setViewportSize(NARROW_WIDE);
      await waitFrames(page, 10);

      await expect(previousMonth(page)).toBeVisible();
      await expectWhollyInViewport(page);
      await expectEdgesAligned(page, field, 'right');
      await expectNoSidewaysScroll(page);
      expect(await widthOfPicker(page), 'the picker keeps its width when the window narrows').toBeCloseTo(widthAtWide, 0);
    });
  });
}

test('opens a day picker that fits at 720px with left edges aligned and 6px under its field', async ({ page }) => {
  await page.setViewportSize(NARROW_WIDE);
  await page.goto(ENTRY_SEARCH_PATH);
  const field = fromField(page);

  await openPickerOf(page, field);

  await expectEdgesAligned(page, field, 'left');
  await expectSixUnder(page, field);
  await expectWhollyInViewport(page);
});

test('shows the Add account Active until day picker whole over the dialog, which neither scrolls nor resizes', async ({ page }) => {
  await page.setViewportSize(TALL_WIDE);
  await page.goto(SETTINGS_PATH);
  const dialog = await openAdd(page, 'Assets', 'account');
  const field = activeUntil(dialog);
  const before = await scrollState(dialog);

  await openPickerOf(page, field);

  await expectWhollyInViewport(page);
  await expectSixUnder(page, field);
  expect(await scrollState(dialog), 'the dialog keeps its size and scroll position while the picker is open').toEqual(before);
  await dayCell(page, 30).click();
  await expect(field).toHaveValue(shownDay('2026-09-30'));
});
