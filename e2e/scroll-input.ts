import { type Page } from '@playwright/test';
import { type Point } from './accounts';
import { viewportOf, waitFrames } from './viewport';

const FRAMES_AFTER_INPUT = 10;

const SWIPE_STEPS = 10;

export type ScrollBy = (page: Page, at: Point, distance: number) => Promise<void>;

export async function wheel(page: Page, at: Point, distance: number): Promise<void> {
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, distance);
  await waitFrames(page, FRAMES_AFTER_INPUT);
}

export async function touchScroll(page: Page, at: Point, distance: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const { height } = viewportOf(page);
  const touchAt = (y: number): Point[] => [{ x: at.x, y: Math.min(Math.max(y, 1), height - 1) }];
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchAt(at.y) });
    for (let step = 1; step <= SWIPE_STEPS; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: touchAt(at.y - (distance * step) / SWIPE_STEPS),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
  await waitFrames(page, FRAMES_AFTER_INPUT);
}
