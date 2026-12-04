import { expect, test, type Locator, type Page } from '@playwright/test';
import { openPicker, SCREENS, startAt, trigger } from './date-presets';
import { signIn } from './session';
import { viewportOf, waitFrames, WIDE } from './viewport';

const TODAY = '2026-09-15';

const GAP = 6;

const NEAR_THE_RIGHT_END = { width: 820, height: WIDE.height } as const;

const NARROWER = { width: 760, height: WIDE.height } as const;

const STILL_NEAR_THE_RIGHT_END = { width: 840, height: WIDE.height } as const;

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('the element has no box');
  return box;
}

async function resizeTo(page: Page, size: { readonly width: number; readonly height: number }): Promise<void> {
  await page.setViewportSize(size);
  await waitFrames(page, 10);
}

async function expectUnderTrigger(page: Page, dialog: Locator): Promise<void> {
  const button = await boxOf(trigger(page));
  const box = await boxOf(dialog);
  expect(
    Math.abs(box.x - button.x),
    `the popover's left edge ${String(box.x)} is the trigger's ${String(button.x)}`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(box.y - (button.y + button.height + GAP)),
    `the popover's top ${String(box.y)} is ${String(GAP)}px under the trigger's bottom ${String(button.y + button.height)}`,
  ).toBeLessThanOrEqual(1);
}

async function expectOnScreen(page: Page, dialog: Locator): Promise<void> {
  const box = await boxOf(dialog);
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
        const before = await boxOf(trigger(page));
        await resizeTo(page, size);
        const after = await boxOf(trigger(page));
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
      const button = await boxOf(trigger(page));
      const dialog = await openPicker(page);
      const box = await boxOf(dialog);
      expect(
        button.x + box.width,
        'the trigger sits so near the right end of its row that a popover aligned to its left edge would overflow',
      ).toBeGreaterThan(NEAR_THE_RIGHT_END.width);

      await expectOnScreen(page, dialog);

      await resizeTo(page, STILL_NEAR_THE_RIGHT_END);
      await expect(dialog).toBeVisible();
      await expectOnScreen(page, dialog);
    });
  });
}
