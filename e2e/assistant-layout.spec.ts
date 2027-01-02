import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ANSWERS,
  ASSISTANT_PATH,
  conversation,
  heading,
  LONG_MESSAGE,
  messageBox,
  MESSAGES,
  newConversation,
  openAssistant,
  scrollConversation,
  send,
  sendButton,
} from './assistant';
import { holdServerActions } from './routes';
import { linkTo, menu, sidebar } from './sidebar';
import { PHONE, scrollEnd, scrollToEnd, scrollY, WIDE } from './viewport';

const VIEWPORTS = [
  { name: 'at a phone width', viewport: PHONE, header: menu },
  { name: 'at a desktop width', viewport: WIDE, header: (page: Page) => linkTo(sidebar(page), ASSISTANT_PATH) },
  { name: 'at a short phone height', viewport: { width: PHONE.width, height: 480 }, header: menu },
  { name: 'at a short desktop height', viewport: { width: 1280, height: 420 }, header: (page: Page) => linkTo(sidebar(page), ASSISTANT_PATH) },
] as const;

type Edges = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

async function edgesOf(locator: Locator): Promise<Edges> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box ?? { x: 0, y: 0, width: 0, height: 0 };
  return { left: x, right: x + width, top: y, bottom: y + height };
}

async function startConversation(page: Page): Promise<void> {
  await send(page, LONG_MESSAGE);
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
}

async function expectPageUnscrolled(page: Page): Promise<void> {
  await expect.poll(() => scrollEnd(page)).toBeLessThanOrEqual(0);
  await scrollToEnd(page);
  expect(await scrollY(page)).toBe(0);
}

for (const { name, viewport, header } of VIEWPORTS) {
  test(`keeps the header, the title and the composer in view while the conversation scrolls ${name}`, async ({ page }) => {
    await openAssistant(page);
    await page.setViewportSize(viewport);
    await startConversation(page);

    for (const end of ['start', 'end'] as const) {
      await scrollConversation(page, end);

      await expectPageUnscrolled(page);
      await expect(header(page)).toBeInViewport({ ratio: 1 });
      await expect(heading(page)).toBeInViewport({ ratio: 1 });
      await expect(messageBox(page)).toBeInViewport({ ratio: 1 });
      await expect(sendButton(page)).toBeInViewport({ ratio: 1 });
    }
  });
}

for (const { name, viewport } of [
  { name: 'at a phone width', viewport: PHONE },
  { name: 'at a desktop width', viewport: WIDE },
]) {
  test(`stands New conversation at the right of the title row once a conversation starts ${name}`, async ({ page }) => {
    await openAssistant(page);
    await page.setViewportSize(viewport);
    await expect(heading(page)).toBeVisible();
    await expect(newConversation(page)).toHaveCount(0);

    await startConversation(page);

    for (const end of ['start', 'end'] as const) {
      await scrollConversation(page, end);

      await expect(newConversation(page)).toBeInViewport({ ratio: 1 });
      const title = await edgesOf(heading(page));
      const button = await edgesOf(newConversation(page));
      expect(button.top, 'on the row of the title').toBeLessThan(title.bottom);
      expect(button.bottom).toBeGreaterThan(title.top);
      expect(button.left, 'after the title').toBeGreaterThanOrEqual(title.right - 1);
      expect(button.right, 'at the right').toBeGreaterThanOrEqual((await edgesOf(sendButton(page))).right - 16);
    }
  });
}

test('disables New conversation while an answer is awaited', async ({ page }) => {
  await openAssistant(page);
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await send(page, MESSAGES.unmatched);

  await expect(newConversation(page)).toBeDisabled();

  held.release();
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await expect(newConversation(page)).toBeEnabled();
});
