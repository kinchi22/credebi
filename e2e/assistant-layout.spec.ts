import { expect, test, type Page } from '@playwright/test';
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
import { boxOf } from './accounts';
import { holdServerActions } from './routes';
import { linkTo, menu, sidebar } from './sidebar';
import { PHONE, scrollEnd, scrollToEnd, scrollY, WIDE } from './viewport';

const VIEWPORTS = [
  { name: 'at a phone width', viewport: PHONE, header: menu },
  { name: 'at a desktop width', viewport: WIDE, header: (page: Page) => linkTo(sidebar(page), ASSISTANT_PATH) },
  { name: 'at a short phone height', viewport: { width: PHONE.width, height: 480 }, header: menu },
  { name: 'at a short desktop height', viewport: { width: 1280, height: 420 }, header: (page: Page) => linkTo(sidebar(page), ASSISTANT_PATH) },
] as const;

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
      const title = await boxOf(heading(page), 'the title');
      const button = await boxOf(newConversation(page), 'New conversation');
      const send = await boxOf(sendButton(page), 'the send button');
      expect(button.y, 'on the row of the title').toBeLessThan(title.y + title.height);
      expect(button.y + button.height).toBeGreaterThan(title.y);
      expect(button.x, 'after the title').toBeGreaterThanOrEqual(title.x + title.width - 1);
      expect(button.x + button.width, 'at the right').toBeGreaterThanOrEqual(send.x + send.width - 16);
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
