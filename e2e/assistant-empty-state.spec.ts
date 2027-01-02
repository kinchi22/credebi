import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ANSWERS,
  conversation,
  examples,
  illustration,
  main,
  messageBox,
  MESSAGES,
  openAssistant,
  recordRequests,
  send,
  sendButton,
} from './assistant';
import { PHONE, scrollEnd } from './viewport';

const ROOMY = [
  { name: 'at a phone width', viewport: PHONE },
  { name: 'at a desktop width', viewport: { width: 1280, height: 1000 } },
] as const;

const SHORT_HEIGHT = 420;

const ILLUSTRATION_SHAPE = 480 / 456;

const ANIMATION = /\.webp/;

const STILL = /\.png/;

type Box = { readonly top: number; readonly bottom: number };

type EmptyState = { readonly region: Box; readonly parts: readonly Box[]; readonly introductions: readonly string[] };

const emptyState = (page: Page): Promise<EmptyState> =>
  examples(page)
    .first()
    .evaluate((example: object) => {
      type Found = {
        parentElement: Found | null;
        textContent: string | null;
        closest: (selector: string) => Found | null;
        querySelectorAll: (selector: string) => Iterable<Found>;
        getBoundingClientRect: () => { top: number; bottom: number; height: number };
      };
      const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (element: Found) => { overflowY: string } };
      const list = (example as Found).closest('ul, ol, [role="list"]') as Found;
      let region = list;
      while (region.parentElement !== null && getComputedStyle(region).overflowY !== 'auto') region = region.parentElement;
      const shown = (selector: string): Found[] =>
        [...region.querySelectorAll(selector)].filter((element) => element.getBoundingClientRect().height > 0);
      const boxOf = (element: Found): { top: number; bottom: number } => {
        const { top, bottom } = element.getBoundingClientRect();
        return { top, bottom };
      };
      const paragraphs = shown('p');
      return {
        region: boxOf(region),
        parts: [...shown('img'), ...paragraphs, list].map(boxOf),
        introductions: paragraphs.map((paragraph) => (paragraph.textContent ?? '').trim()),
      };
    });

function expectTogetherInTheMiddle({ region, parts }: EmptyState): void {
  expect(parts, 'the illustration, the introduction and the suggestions').toHaveLength(3);
  const ordered = [...parts].sort((one, other) => one.top - other.top);
  for (const [index, part] of ordered.slice(1).entries()) {
    expect(part.top - (ordered[index]?.bottom ?? Number.NaN)).toBeLessThanOrEqual(48);
  }
  const above = Math.min(...parts.map((part) => part.top)) - region.top;
  const below = region.bottom - Math.max(...parts.map((part) => part.bottom));
  expect(above).toBeGreaterThanOrEqual(0);
  expect(Math.abs(above - below), 'as much room above as below').toBeLessThanOrEqual(24);
}

const sourceOf = (picture: Locator): Promise<string> =>
  picture.evaluate((element: object) => decodeURIComponent((element as { currentSrc: string }).currentSrc));

const shapeOf = (picture: Locator): Promise<number> =>
  picture.evaluate((element: object) => {
    const { naturalWidth, naturalHeight } = element as { naturalWidth: number; naturalHeight: number };
    return naturalWidth / naturalHeight;
  });

const heightOf = async (picture: Locator): Promise<number> =>
  (await picture.count()) === 0 ? 0 : ((await picture.boundingBox())?.height ?? 0);

async function expectIllustration(page: Page, file: RegExp): Promise<void> {
  const picture = illustration(page);
  await expect(picture).toBeVisible();
  await expect.poll(() => shapeOf(picture)).toBeCloseTo(ILLUSTRATION_SHAPE, 1);
  expect(await sourceOf(picture)).toMatch(file);
  await expect(main(page).getByRole('img')).toHaveCount(0);
}

for (const { name, viewport } of ROOMY) {
  test(`stands the illustration, the introduction and the suggestions together in the middle ${name}, until a message is sent`, async ({ page }) => {
    await openAssistant(page);
    await page.setViewportSize(viewport);

    await expectIllustration(page, ANIMATION);
    await expect(examples(page)).toHaveCount(3);
    await expect(async () => {
      expectTogetherInTheMiddle(await emptyState(page));
    }).toPass();
    const introduction = (await emptyState(page)).introductions[0] ?? '';
    expect(introduction).not.toBe('');

    await send(page, MESSAGES.unmatched);

    await expect(conversation(page)).toContainText(ANSWERS.unmatched);
    await expect(illustration(page)).toHaveCount(0);
    await expect(examples(page)).toHaveCount(0);
    await expect(main(page).getByText(introduction, { exact: true })).toHaveCount(0);
  });
}

test('shows the still illustration under reduced motion, hidden from assistive technology, and never fetches the animation', async ({ page }) => {
  const requestsOf = recordRequests(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAssistant(page);

  await expectIllustration(page, STILL);

  await page.waitForLoadState('networkidle');
  expect(requestsOf(STILL)).toContain(await sourceOf(illustration(page)));
  expect(requestsOf(ANIMATION)).toEqual([]);
});

for (const { name, width } of [
  { name: 'at a phone width', width: PHONE.width },
  { name: 'at a desktop width', width: 1280 },
]) {
  test(`gives up the illustration's room before the composer's when the height is short ${name}`, async ({ page }) => {
    await openAssistant(page);
    await page.setViewportSize({ width, height: PHONE.height });
    await expect(illustration(page)).toBeVisible();
    await expect.poll(() => heightOf(illustration(page))).toBeGreaterThan(0);
    const tall = await heightOf(illustration(page));

    await page.setViewportSize({ width, height: SHORT_HEIGHT });

    await expect.poll(() => heightOf(illustration(page))).toBeLessThan(tall);
    await expect(messageBox(page)).toBeInViewport({ ratio: 1 });
    await expect(sendButton(page)).toBeInViewport({ ratio: 1 });
    await expect.poll(() => scrollEnd(page)).toBeLessThanOrEqual(0);
  });
}
