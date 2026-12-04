import { expect, test, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { bottom, boxOf } from './accounts';
import { openPicker, SCREENS, startAt, trigger } from './date-presets';
import { signIn } from './session';
import { viewportOf, waitFrames, WIDE } from './viewport';

const TODAY = '2026-09-15';

const GAP = 6;

const NEAR_THE_RIGHT_END: ViewportSize = { width: 820, height: WIDE.height };

const NARROWER: ViewportSize = { width: 760, height: WIDE.height };

const STILL_NEAR_THE_RIGHT_END: ViewportSize = { width: 840, height: WIDE.height };

async function resizeTo(page: Page, size: ViewportSize): Promise<void> {
  await page.setViewportSize(size);
  await waitFrames(page, 10);
}

async function expectUnderTrigger(page: Page, dialog: Locator): Promise<void> {
  const button = await boxOf(trigger(page), 'the trigger');
  const box = await boxOf(dialog, 'the popover');
  expect(
    Math.abs(box.x - button.x),
    `the popover's left edge ${String(box.x)} is the trigger's ${String(button.x)}`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(box.y - (bottom(button) + GAP)),
    `the popover's top ${String(box.y)} is ${String(GAP)}px under the trigger's bottom ${String(bottom(button))}`,
  ).toBeLessThanOrEqual(1);
}

async function expectTriggerNearRightEnd(page: Page, dialog: Locator): Promise<void> {
  const button = await boxOf(trigger(page), 'the trigger');
  const box = await boxOf(dialog, 'the popover');
  const { width } = viewportOf(page);
  expect(
    button.x + box.width,
    `the trigger sits so near the right end of its row at ${String(width)}px that a popover aligned to its left edge would overflow`,
  ).toBeGreaterThan(width);
}

async function expectOnScreen(page: Page, dialog: Locator): Promise<void> {
  const box = await boxOf(dialog, 'the popover');
  const { width } = viewportOf(page);
  expect(box.x, 'the popover starts inside the left edge of the viewport').toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `the popover ends inside the right edge of the ${String(width)}px viewport`).toBeLessThanOrEqual(width);
}

for (const screen of SCREENS) {
  test.describe(`${screen.name}: the Date presets popover`, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page);
    });

    test('stays under its trigger, left edges aligned, when resizing moves the trigger with the popover open', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);
      await expectUnderTrigger(page, dialog);

      for (const size of [NARROWER, WIDE]) {
        const before = await boxOf(trigger(page), 'the trigger');
        await resizeTo(page, size);
        const after = await boxOf(trigger(page), 'the trigger');
        expect(
          Math.abs(after.x - before.x) + Math.abs(after.y - before.y),
          `resizing to ${String(size.width)}px moves the trigger`,
        ).toBeGreaterThan(1);

        await expect(dialog).toBeVisible();
        await expectUnderTrigger(page, dialog);
      }
    });

    test('opens wholly inside the viewport with the trigger near the right end of its row, and stays so when resized with it open', async ({ page }) => {
      await page.setViewportSize(NEAR_THE_RIGHT_END);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);
      await expectTriggerNearRightEnd(page, dialog);
      await expectOnScreen(page, dialog);

      await resizeTo(page, STILL_NEAR_THE_RIGHT_END);
      await expect(dialog).toBeVisible();
      await expectTriggerNearRightEnd(page, dialog);
      await expectOnScreen(page, dialog);
    });
  });
}
