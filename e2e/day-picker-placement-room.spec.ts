import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN, bottom, boxOf } from './accounts';
import { gridMonth } from './assets-and-liabilities-trend';
import { fixToday } from './date-presets';
import { chooseDateOf, frameOf } from './day-input';
import { expectWhollyInViewport, monthHeading, TODAY, todayButton } from './day-picker';
import { dateField, DAY, listedEntry, openEntryForm, postEntries, twoLine } from './entries';
import { firstDayField, openAddOn, RECURRING_TAB } from './recurring-entries';
import { signIn } from './session';
import { scrollToEnd, scrollToTop, viewportOf, waitFrames, WIDE } from './viewport';

const GAP = 6;

const TOLERANCE = 1;

const TALL = { width: WIDE.width, height: 1080 } as const;

const SHORT = { width: WIDE.width, height: 450 } as const;

const NEAR_THE_TOP = 20;

const ENTRIES_TO_SCROLL_PAST = 30;

const memoBelowTheForm = (index: number): string => `Below the form ${String(index)}`;

const calendar = (page: Page): Locator => page.getByRole('dialog', { name: 'Calendar', exact: true });

const settle = (page: Page): Promise<void> => waitFrames(page, 10);

async function roomAround(page: Page, field: Locator): Promise<{ above: number; under: number; needed: number }> {
  const frame = await frameOf(field);
  const { height } = await boxOf(calendar(page), 'the Calendar popover');
  return { above: frame.y, under: viewportOf(page).height - bottom(frame), needed: height + GAP };
}

async function expectFittingNeitherSide(page: Page, field: Locator): Promise<void> {
  const { above, under, needed } = await roomAround(page, field);
  expect(needed, 'the popover does not fit above the field').toBeGreaterThan(above);
  expect(needed, 'the popover does not fit under the field').toBeGreaterThan(under);
}

async function expectSixUnder(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await boxOf(calendar(page), 'the Calendar popover');
  expect(
    Math.abs(box.y - bottom(frame) - GAP),
    `the popover's top ${String(box.y)} is ${String(GAP)}px under the field's bottom ${String(bottom(frame))}`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function expectSixUnderOrAbove(page: Page, field: Locator): Promise<void> {
  const frame = await frameOf(field);
  const box = await boxOf(calendar(page), 'the Calendar popover');
  const under = box.y - bottom(frame);
  const above = frame.y - bottom(box);
  expect(
    Math.min(Math.abs(under - GAP), Math.abs(above - GAP)),
    `the popover is ${String(GAP)}px from its field, not ${String(under)}px under it or ${String(above)}px above it`,
  ).toBeLessThanOrEqual(TOLERANCE);
}

async function expectWholeDayPickerInViewport(page: Page): Promise<void> {
  await expectWhollyInViewport(page);
  await expect(todayButton(page)).toBeInViewport({ ratio: 1 });
}

async function openWhereNeitherSideFits(page: Page, field: Locator): Promise<void> {
  await chooseDateOf(field).click();
  await expect(todayButton(page)).toBeVisible();
  await settle(page);
  await expectFittingNeitherSide(page, field);
  await expectWholeDayPickerInViewport(page);
}

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await fixToday(page, TODAY);
});

test.describe("from a Recurring entry's first day, where the popover fits on neither side", () => {
  let field: Locator;

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(WIDE);
    await openEntryForm(page, 'Two-line mode');
    field = firstDayField(await openAddOn(page, RECURRING_TAB));
    await field.fill('20250304');
    await openWhereNeitherSideFits(page, field);
  });

  test('puts the month grid 6px from the field, and shows the whole day picker again after it', async ({ page }) => {
    await monthHeading(page, '2025/03').click();
    await expect(gridMonth(page, 'Mar 2025')).toBeVisible();
    await settle(page);

    await expectSixUnderOrAbove(page, field);

    await gridMonth(page, 'Mar 2025').click();
    await expect(todayButton(page)).toBeVisible();
    await settle(page);

    await expectWholeDayPickerInViewport(page);
  });

  test('puts the popover 6px under the field once the window grows enough for it', async ({ page }) => {
    await page.setViewportSize(TALL);
    await settle(page);

    const { under, needed } = await roomAround(page, field);
    expect(under, 'the popover fits under the field').toBeGreaterThanOrEqual(needed);
    await expectSixUnder(page, field);
  });
});

test('keeps the popover on the screen when the page scrolls away and back, and puts it 6px under the field where it fits there', async ({ page }) => {
  await page.setViewportSize(SHORT);
  await postEntries(
    page,
    Array.from({ length: ENTRIES_TO_SCROLL_PAST }, (_, index) => twoLine({ day: DAY, memo: memoBelowTheForm(index) })),
  );
  const field = dateField(await openEntryForm(page, 'Two-line mode'));
  await expect(listedEntry(page, memoBelowTheForm(ENTRIES_TO_SCROLL_PAST - 1))).toBeVisible();
  await openWhereNeitherSideFits(page, field);

  await scrollToEnd(page);
  await expect(field).not.toBeInViewport();
  await settle(page);
  await scrollToTop(page);
  await settle(page);

  await expectWholeDayPickerInViewport(page);

  const distance = (await frameOf(field)).y - NEAR_THE_TOP;
  await page.evaluate(`window.scrollBy(0, ${String(distance)})`);
  await settle(page);
  expect(
    Math.abs((await frameOf(field)).y - NEAR_THE_TOP),
    'the field is near the top of the window',
  ).toBeLessThanOrEqual(TOLERANCE);
  const { under, needed } = await roomAround(page, field);
  expect(under, 'the popover fits under the field').toBeGreaterThanOrEqual(needed);

  await expectSixUnder(page, field);

  await scrollToTop(page);
  await settle(page);

  await expectWholeDayPickerInViewport(page);
});
