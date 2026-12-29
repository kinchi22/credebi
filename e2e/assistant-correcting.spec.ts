import { expect, test } from '@playwright/test';
import {
  ASSISTANT,
  cardLine,
  cardOf,
  cards,
  conversation,
  editButton,
  expectInBooks,
  freshRef,
  MESSAGES,
  openAssistant,
  post,
  postButton,
  propose,
  send,
  withRef,
} from './assistant';
import { amountShown, editDialog, submit } from './entries';
import { discardButton, discardDialog, keepEditingButton } from './dialog';
import { warningsRaisedBy } from './leaving';
import { ENTRIES_URL } from './routes';
import { linkTo, sidebar } from './sidebar';

test('changes the card, and posts nothing, when the entry form is saved', async ({ page }) => {
  await openAssistant(page);
  const [ref, other] = [freshRef(), freshRef()];
  const card = await propose(page, MESSAGES.lunch, ref);

  await editButton(card).click();
  const dialog = editDialog(page);
  await expect(dialog.getByLabel('Memo')).toHaveValue(new RegExp(ref));
  await expect(dialog.getByLabel('Amount')).toHaveValue(/^9,?000$/);
  await dialog.getByLabel('Amount').fill('9500');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await expect(cardLine(card, 'Food')).toContainText(amountShown('9,500'));
  await expect(card).toContainText(ASSISTANT.en.proposed);
  await post(await propose(page, MESSAGES.lunch, other));
  await expectInBooks(page, ref, 0, other);
  await post(card);
  await expectInBooks(page, ref, 1);
});

test('replaces the card on a correction in words, keeping what was edited, and leaves the old card inactive', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const first = await propose(page, MESSAGES.lunch, ref);
  await editButton(first).click();
  const dialog = editDialog(page);
  await dialog.getByLabel('Memo').fill(`edited ${ref}`);
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await send(page, withRef(MESSAGES.correct, ref));

  await expect(cards(page)).toHaveCount(2);
  const [old, replacement] = [cards(page).nth(0), cards(page).nth(1)];
  await expect(replacement).toContainText(`edited ${ref}`);
  await expect(cardLine(replacement, 'Food')).toContainText(amountShown('10,000'));
  await expect(replacement).toContainText(ASSISTANT.en.proposed);
  await expect(old).toContainText(ASSISTANT.en.replaced);
  await expect(old).toContainText('Lunch');
  await expect(old).toContainText(amountShown('9,000'));
  await expect(old).not.toContainText(ASSISTANT.en.proposed);
  await expect(postButton(old)).toHaveCount(0);
  await expect(editButton(old)).toHaveCount(0);
  await post(replacement);
  await expectInBooks(page, ref, 1);
});

test('asks before leaving with a card that is not posted', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  const leave = linkTo(sidebar(page), '/entries');

  await leave.click();
  await expect(discardDialog(page)).toBeVisible();
  await keepEditingButton(page).click();
  await expect(discardDialog(page)).toBeHidden();
  await expect(card).toContainText(ASSISTANT.en.proposed);

  await leave.click();
  await discardButton(page).click();
  await expect(page).toHaveURL(ENTRIES_URL);
});

test('has the browser ask before closing the tab with a card that is not posted', async ({ page }) => {
  await openAssistant(page);
  await propose(page, MESSAGES.lunch, freshRef());

  expect(await warningsRaisedBy(page, 'closing the tab')).toEqual(['beforeunload']);
});

test('lets the User leave once every card is posted or replaced', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await propose(page, MESSAGES.lunch, ref);
  await send(page, withRef(MESSAGES.correct, ref));
  await expect(cards(page)).toHaveCount(2);
  await post(cardOf(page, ref).last());
  await expect(conversation(page)).toContainText(ASSISTANT.en.replaced);

  await linkTo(sidebar(page), '/entries').click();

  await expect(page).toHaveURL(ENTRIES_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});
