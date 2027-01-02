import { expect, test } from '@playwright/test';
import {
  ASSISTANT_PATH,
  cardOf,
  cards,
  conversation,
  freshRef,
  main,
  messageBox,
  MESSAGES,
  newConversation,
  openAssistant,
  post,
  propose,
  revokeAccess,
  send,
  sendButton,
  withRef,
  NOT_YET_POSTED,
  UNPOSTED,
  DISCARDED,
} from './assistant';
import { discardButton, discardDialog, keepEditingButton } from './dialog';
import { abortServerActions, CONTACT_PATH } from './routes';
import { sectionError, tryAgain } from './section-states';
import { linkTo } from './sidebar';

test('keeps the message of a failed answer and answers it on Try again', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const network = await abortServerActions(page, ASSISTANT_PATH);
  await send(page, withRef(MESSAGES.lunch, ref));
  await expect(sectionError(page)).toHaveText(/\S/);
  await expect(conversation(page)).toContainText(withRef(MESSAGES.lunch, ref));
  network.release();

  await tryAgain(page).click();

  await expect(cardOf(page, ref)).toHaveCount(1);
  await expect(sectionError(page)).toHaveCount(0);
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

    await expect(sectionError(page)).toHaveText(/\S/);
    await expect(tryAgain(page)).toBeVisible();
    await expect(conversation(page)).toContainText(withRef(message, ref));
    await expect(cards(page)).toHaveCount(0);
  });
}

test('shows the proposal the model balances on a second try', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();

  await propose(page, MESSAGES.unbalancedRetry, ref);

  await expect(sectionError(page)).toHaveCount(0);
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

  await expect(linkTo(main(page), CONTACT_PATH)).toBeVisible();
  await expect(cardOf(page, ref)).toHaveCount(0);
});

test('asks before New conversation drops a card that is not posted', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);

  await newConversation(page).click();
  await expect(discardDialog(page).getByRole('paragraph')).toContainText(UNPOSTED);
  await expect(discardDialog(page).getByRole('paragraph')).toContainText(DISCARDED);
  await keepEditingButton(page).click();
  await expect(discardDialog(page)).toBeHidden();
  await expect(card).toContainText(NOT_YET_POSTED);

  await newConversation(page).click();
  await discardButton(page).click();

  await expect(cards(page)).toHaveCount(0);
  await expect(conversation(page)).not.toContainText(ref);
  await expect(messageBox(page)).toBeVisible();
});
