import { expect, test } from '@playwright/test';
import {
  ageMessagesSent,
  ANSWERS,
  cardOf,
  CONVERSATION_MESSAGE_LIMIT,
  conversation,
  DAILY_MESSAGE_LIMIT,
  failure,
  freshRef,
  MESSAGE_CHARACTER_LIMIT,
  messageBox,
  MESSAGES,
  newConversation,
  openAssistant,
  post,
  propose,
  recordMessagesSent,
  send,
  sendButton,
  withRef,
} from './assistant';

test('takes a message of 2,000 characters and refuses a longer one, keeping it in the field', async ({ page }) => {
  await openAssistant(page);
  await send(page, 'a'.repeat(MESSAGE_CHARACTER_LIMIT));
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  const long = 'b'.repeat(MESSAGE_CHARACTER_LIMIT + 1);

  await messageBox(page).fill(long);
  await sendButton(page).click();

  await expect(failure(page)).toContainText('2,000');
  await expect(messageBox(page)).toHaveValue(long);
  await expect(conversation(page)).not.toContainText('bbbbbbbbbb');
});

test('stops a conversation at 30 messages and goes on in a new one', async ({ page }) => {
  test.slow();
  await openAssistant(page);
  for (let sent = 1; sent <= CONVERSATION_MESSAGE_LIMIT; sent += 1) {
    await send(page, `Hello ${String(sent)}`);
    await expect(conversation(page).getByText(ANSWERS.unmatched)).toHaveCount(sent);
  }

  await messageBox(page).fill('One too many');
  await sendButton(page).click();

  await expect(failure(page)).toContainText('New conversation');
  await expect(conversation(page)).not.toContainText('One too many');
  await newConversation(page).click();
  await send(page, MESSAGES.unmatched);
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
});

test('refuses the 51st message in 24 hours, says when to go on, and goes on then', async ({ page }) => {
  const identifier = await openAssistant(page);
  await recordMessagesSent(identifier, DAILY_MESSAGE_LIMIT - 1);
  await post(await propose(page, MESSAGES.lunch, freshRef()));
  const ref = freshRef();

  await messageBox(page).fill(withRef(MESSAGES.lunch, ref));
  await sendButton(page).click();

  await expect(failure(page)).toContainText('24 hours');
  await expect(cardOf(page, ref)).toHaveCount(0);
  await ageMessagesSent(identifier);
  await messageBox(page).fill('');
  await page.reload();
  await propose(page, MESSAGES.lunch, ref);
});

test('counts a failed answer against the limit', async ({ page }) => {
  const identifier = await openAssistant(page);
  await recordMessagesSent(identifier, DAILY_MESSAGE_LIMIT - 1);
  await send(page, withRef(MESSAGES.providerDown, freshRef()));
  await expect(failure(page)).toHaveText(/\S/);
  const ref = freshRef();

  await messageBox(page).fill(withRef(MESSAGES.lunch, ref));
  await sendButton(page).click();

  await expect(failure(page)).toContainText('24 hours');
  await expect(cardOf(page, ref)).toHaveCount(0);
});
