import { expect, test } from '@playwright/test';
import {
  ASSISTANT,
  ASSISTANT_PATH,
  cardLine,
  contactLinkInMain,
  editButton,
  endAccount,
  entriesLink,
  expectInBooks,
  freshRef,
  MESSAGES,
  openAssistant,
  post,
  postButton,
  propose,
  revokeAccess,
} from './assistant';
import { amountShown, editDialog, listedEntry, submit } from './entries';
import { ENTRIES_URL, loseServerActionReplies } from './routes';

test('posts nothing until Post is pressed, whatever the message says', async ({ page }) => {
  await openAssistant(page);
  const [waiting, posted] = [freshRef(), freshRef()];
  const unposted = await propose(page, MESSAGES.pasted, waiting);
  const other = await propose(page, MESSAGES.lunch, posted);
  await expect(unposted).toContainText(ASSISTANT.en.proposed);

  await post(other);

  await expect(unposted).toContainText(ASSISTANT.en.proposed);
  await expectInBooks(page, waiting, 0, posted);
});

test('posts what the card shows, and marks the card as posted with a link to Entries', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.split, ref);
  const day = /\d{4}-\d{2}-\d{2}/.exec(await card.innerText())?.[0] ?? 'no day on the card';

  await post(card);

  await expect(card).not.toContainText(ASSISTANT.en.proposed);
  await expect(postButton(card)).toHaveCount(0);
  await expect(editButton(card)).toHaveCount(0);
  await expect(card.and(page.locator(':focus')).or(card.locator(':focus'))).toHaveCount(1);
  await entriesLink(card).click();
  await expect(page).toHaveURL(ENTRIES_URL);
  const entry = listedEntry(page, ref);
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText(day);
  await expect(entry).toContainText('Groceries');
  await expect(entry).toContainText(amountShown('31,500'));
  for (const account of ['Food', 'Transportation', 'Credit card payable']) await expect(entry).toContainText(account);
});

test('posts once when Post is pressed twice', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);

  await postButton(card).dblclick();

  await expect(card).toContainText(ASSISTANT.en.posted);
  await expectInBooks(page, ref, 1);
});

test('posts once when Post is pressed again after the answer was lost', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  const lost = await loseServerActionReplies(page, ASSISTANT_PATH);
  await postButton(card).click();
  await expect(card.getByRole('alert')).toBeVisible();
  lost.release();

  await post(card);

  await expectInBooks(page, ref, 1);
});

test('says the Entry was already posted when a card changed after a lost answer is posted again', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  const lost = await loseServerActionReplies(page, ASSISTANT_PATH);
  await postButton(card).click();
  await expect(card.getByRole('alert')).toBeVisible();
  lost.release();
  await editButton(card).click();
  const dialog = editDialog(page);
  await dialog.getByLabel('Amount').fill('9500');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await postButton(card).click();

  await expect(card).toContainText(ASSISTANT.en.alreadyPosted);
  await expect(entriesLink(card)).toBeVisible();
  await expectInBooks(page, ref, 1);
});

test('shows a refusal on the card with its values kept, and posts once they are fixed', async ({ page }) => {
  const identifier = await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  await endAccount(identifier, 'Food');

  await postButton(card).click();

  await expect(card.getByRole('alert')).toBeVisible();
  await expect(card).toContainText(ASSISTANT.en.proposed);
  await expect(cardLine(card, 'Food').first()).toContainText(amountShown('9,000'));
  await editButton(card).click();
  const dialog = editDialog(page);
  await dialog.getByLabel('Date').fill('2000-01-01');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();
  await post(card);
  await expectInBooks(page, ref, 1);
});

test('posts nothing from a card once access is revoked, and explains why', async ({ page }) => {
  const identifier = await openAssistant(page);
  const [revoked, earlier] = [freshRef(), freshRef()];
  const first = await propose(page, MESSAGES.lunch, earlier);
  await post(first);
  const card = await propose(page, MESSAGES.lunch, revoked);
  await revokeAccess(identifier);

  await postButton(card).click();

  await expect(contactLinkInMain(page)).toBeVisible();
  await expectInBooks(page, revoked, 0, earlier);
});
