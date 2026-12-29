import { expect, test } from '@playwright/test';
import {
  ASSISTANT_PATH,
  cardOf,
  cards,
  contactLinkInMain,
  conversation,
  failure,
  freshRef,
  messageBox,
  MESSAGES,
  newConversation,
  openAssistant,
  post,
  propose,
  revokeAccess,
  send,
  sendButton,
  tryAgain,
  withRef,
} from './assistant';
import { abortServerActions } from './routes';

test('keeps the message of a failed answer and answers it on Try again', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const network = await abortServerActions(page, ASSISTANT_PATH);
  await send(page, withRef(MESSAGES.lunch, ref));
  await expect(failure(page)).toHaveText(/\S/);
  await expect(conversation(page)).toContainText(withRef(MESSAGES.lunch, ref));
  network.release();

  await tryAgain(page).click();

  await expect(cardOf(page, ref)).toHaveCount(1);
  await expect(failure(page)).toHaveCount(0);
});

for (const { name, message } of [
  { name: 'the provider fails', message: MESSAGES.providerDown },
  { name: 'the answer is cut off', message: MESSAGES.cutOff },
  { name: 'the proposal stays unbalanced', message: MESSAGES.unbalanced },
]) {
  test(`shows the failure message and no card when ${name}`, async ({ page }) => {
    await openAssistant(page);
    const ref = freshRef();

    await send(page, withRef(message, ref));

    await expect(failure(page)).toHaveText(/\S/);
    await expect(tryAgain(page)).toBeVisible();
    await expect(conversation(page)).toContainText(withRef(message, ref));
    await expect(cards(page)).toHaveCount(0);
  });
}

test('shows the proposal the model balances on a second try', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();

  await propose(page, MESSAGES.unbalancedRetry, ref);

  await expect(failure(page)).toHaveCount(0);
});

test('starts an empty conversation on New conversation', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await post(await propose(page, MESSAGES.lunch, ref));

  await newConversation(page).click();

  await expect(cards(page)).toHaveCount(0);
  await expect(conversation(page)).not.toContainText(ref);
  await expect(messageBox(page)).toBeVisible();
});

test('stops an open conversation at its next message once access is revoked', async ({ page }) => {
  const identifier = await openAssistant(page);
  await propose(page, MESSAGES.lunch, freshRef());
  await revokeAccess(identifier);
  const ref = freshRef();

  await messageBox(page).fill(withRef(MESSAGES.lunch, ref));
  await sendButton(page).click();

  await expect(contactLinkInMain(page)).toBeVisible();
  await expect(cardOf(page, ref)).toHaveCount(0);
});
