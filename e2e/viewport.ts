import { expect, type Locator, type Page, type ViewportSize } from '@playwright/test';

export const PHONE = { width: 390, height: 844 } as const;

export const WIDE = { width: 1280, height: 720 } as const;

export const WIDE_BELOW_SPLIT = { width: 1024, height: 720 } as const;

export const JUST_BELOW_SPLIT = { width: 1279, height: 720 } as const;

export const TABLET_PORTRAIT = { width: 768, height: 1024 } as const;

export const WIDE_BESIDE_SIDEBAR = { width: 800, height: 900 } as const;

export async function atBothWidths(
  page: Page,
  path: string,
  check: (viewport: ViewportSize) => Promise<void>,
): Promise<void> {
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    await check(viewport);
  }
}

export function viewportOf(page: Page): ViewportSize {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error('the page has no viewport');
  return viewport;
}

export const scrollY = async (page: Page): Promise<number> => Number(await page.evaluate('window.scrollY'));

export const scrollEnd = async (page: Page): Promise<number> =>
  Number(await page.evaluate('document.documentElement.scrollHeight - window.innerHeight'));

export async function scrollToEnd(page: Page): Promise<void> {
  await page.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)');
}

export async function scrollToTop(page: Page): Promise<void> {
  await page.evaluate('window.scrollTo(0, 0)');
}

export async function expectWithinPhone(page: Page, locator: Locator): Promise<void> {
  const box = await locator.boundingBox();
  expect(box?.x ?? Number.NaN).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? Number.NaN) + (box?.width ?? Number.NaN)).toBeLessThanOrEqual(PHONE.width);
  const scrollWidth = Number(await page.evaluate('document.documentElement.scrollWidth'));
  expect(scrollWidth).toBeLessThanOrEqual(PHONE.width);
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const viewportWidth = Number(await page.evaluate('document.documentElement.clientWidth'));
  expect(Number(await page.evaluate('document.documentElement.scrollWidth')), 'the page does not scroll sideways').toBeLessThanOrEqual(
    viewportWidth,
  );
}

const AT_LEAST_16PX = /^(?:1[6-9]|[2-9]\d|\d{3,})(?:\.\d+)?px$/;

export async function expectTypedWithoutZoom(control: Locator): Promise<void> {
  await expect(control, 'a control smaller than 16px makes iOS Safari zoom in on focus').toHaveCSS(
    'font-size',
    AT_LEAST_16PX,
  );
}

export async function waitFrames(page: Page, frames: number): Promise<void> {
  await page.evaluate(
    `new Promise((resolve) => { let left = ${String(frames)}; const next = () => { left -= 1; if (left === 0) resolve(); else requestAnimationFrame(next); }; requestAnimationFrame(next); })`,
  );
}
