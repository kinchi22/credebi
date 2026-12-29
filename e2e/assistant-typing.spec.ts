import { expect, test } from '@playwright/test';
import {
  ANSWERS,
  ASSISTANT_PATH,
  cardLine,
  conversation,
  freshRef,
  messageBox,
  MESSAGES,
  openAssistant,
  post,
  postButton,
  propose,
  sendButton,
  editButton,
} from './assistant';
import { loadingIndicator } from './loading-indicator';
import { holdServerActions } from './routes';
import { expectNoSidewaysScroll, expectWithinPhone, PHONE } from './viewport';

test('sends on Enter and adds a line on Shift+Enter', async ({ page }) => {
  await openAssistant(page);
  const field = messageBox(page);
  await field.fill('Hello');

  await field.press('Shift+Enter');
  await field.pressSequentially('again');
  await expect(field).toHaveValue('Hello\nagain');
  await expect(conversation(page)).not.toContainText('again');

  await field.press('Enter');

  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await expect(conversation(page)).toContainText('again');
  await expect(field).toHaveValue('');
});

test('sends nothing on an Enter that ends a composition', async ({ page }) => {
  await openAssistant(page);
  const field = messageBox(page);
  await field.fill(MESSAGES.korean);

  await field.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, isComposing: true });
  await field.press('Shift+Enter');

  await expect(field).toHaveValue(`${MESSAGES.korean}\n`);
  await expect(conversation(page)).not.toContainText(MESSAGES.korean);
  await field.press('Enter');
  await expect(conversation(page)).toContainText(MESSAGES.korean);
});

test('shows that an answer is being prepared, then announces it in the conversation', async ({ page }) => {
  await openAssistant(page);
  await expect(conversation(page)).toBeAttached();
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await messageBox(page).fill(MESSAGES.outOfScope);
  await sendButton(page).click();
  await expect(loadingIndicator(page)).toBeVisible();

  held.release();

  await expect(conversation(page)).toContainText(ANSWERS.outOfScope);
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(conversation(page)).not.toHaveAttribute('aria-live', 'off');
});

test('scrolls to each new answer', async ({ page }) => {
  await openAssistant(page);
  await page.setViewportSize({ width: 1280, height: 520 });

  for (let proposal = 0; proposal < 3; proposal += 1) {
    const card = await propose(page, MESSAGES.lunch, freshRef());
    await expect(postButton(card)).toBeInViewport();
    await expect(messageBox(page)).toBeInViewport({ ratio: 1 });
  }
});

test('keeps the conversation, the card and the field usable at a narrow width', async ({ page }) => {
  await openAssistant(page);
  await page.setViewportSize(PHONE);
  const ref = freshRef();

  const card = await propose(page, MESSAGES.split, ref);

  await expect(cardLine(card, 'Credit card payable')).toBeVisible();
  await expectWithinPhone(page, card);
  await expectWithinPhone(page, editButton(card));
  await expectWithinPhone(page, postButton(card));
  await expectWithinPhone(page, messageBox(page));
  await expectWithinPhone(page, sendButton(page));
  await expectNoSidewaysScroll(page);
  await post(card);
});
