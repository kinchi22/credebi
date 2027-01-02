import { expect, test } from '@playwright/test';
import {
  ANSWERS,
  cardLine,
  cardOf,
  cardStatus,
  cards,
  conversation,
  editButton,
  expectBookLines,
  expectInBooks,
  freshRef,
  MESSAGES,
  openAssistant,
  openCardEdit,
  pageLink,
  post,
  postButton,
  propose,
  send,
  withRef,
  NOT_YET_POSTED,
  POSTED,
  REPLACED,
  UNPOSTED,
  DISCARDED,
} from './assistant';
import { amountShown, saveEdit } from './entries';
import { discardButton, discardDialog, keepEditingButton } from './dialog';
import { warningsRaisedBy } from './leaving';
import { ENTRIES_PATH, ENTRIES_URL } from './routes';
import { linkTo, sidebar } from './sidebar';

test('changes the card, and posts nothing, when the entry form is saved', async ({ page }) => {
  await openAssistant(page);
  const [ref, other] = [freshRef(), freshRef()];
  const card = await propose(page, MESSAGES.lunch, ref);

  const dialog = await openCardEdit(card);
  await expect(dialog.getByLabel('Memo')).toHaveValue(new RegExp(ref));
  await expect(dialog.getByLabel('Amount')).toHaveValue(/^9,?000$/);
  await dialog.getByLabel('Amount').fill('9500');
  await saveEdit(dialog);

  await expect(cardLine(card, 'Food')).toContainText(amountShown('9,500'));
  await expect(card).toContainText(NOT_YET_POSTED);
  await post(await propose(page, MESSAGES.lunch, other));
  await expectInBooks(page, ref, 0, other);
  await post(card);
  await expectInBooks(page, ref, 1);
  await expectBookLines(ref, [
    ['credit', 'Cash', 9500],
    ['debit', 'Food', 9500],
  ]);
});

test('replaces the card on a correction in words, keeping what was edited, and leaves the old card inactive', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const first = await propose(page, MESSAGES.lunch, ref);
  const dialog = await openCardEdit(first);
  await dialog.getByLabel('Memo').fill(`edited ${ref}`);
  await saveEdit(dialog);
  await expect(first).toContainText(NOT_YET_POSTED);

  await send(page, withRef(MESSAGES.correct, ref));

  await expect(cards(page)).toHaveCount(2);
  const [old, replacement] = [cards(page).nth(0), cards(page).nth(1)];
  await expect(replacement).toContainText(`edited ${ref}`);
  await expect(cardLine(replacement, 'Food')).toContainText(amountShown('10,000'));
  await expect(replacement).toContainText(NOT_YET_POSTED);
  await expect(old).toContainText(REPLACED);
  await expect(old).toContainText('Lunch');
  await expect(old).toContainText(amountShown('9,000'));
  await expect(old).not.toContainText(NOT_YET_POSTED);
  await expect(postButton(old)).toHaveCount(0);
  await expect(editButton(old)).toHaveCount(0);
  await post(replacement);
  await expectInBooks(page, ref, 1);
  await expectBookLines(ref, [
    ['credit', 'Cash', 10_000],
    ['debit', 'Food', 10_000],
  ]);
});

test('never replaces a posted card, and points to Entries', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  await post(card);

  await send(page, withRef(MESSAGES.correct, ref));

  await expect(conversation(page)).toContainText(ANSWERS.postedChange);
  await expect(pageLink(page, ENTRIES_PATH)).toHaveAccessibleName('Entries');
  await expect(cards(page)).toHaveCount(1);
  await expect(cardStatus(card)).toHaveText(POSTED);
  await expect(card).toContainText(amountShown('9,000'));
  await expect(linkTo(card, ENTRIES_PATH)).toBeVisible();
  await expect(postButton(card)).toHaveCount(0);
  await expectBookLines(ref, [
    ['credit', 'Cash', 9000],
    ['debit', 'Food', 9000],
  ]);
});

test('asks before leaving with a card that is not posted', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  const leave = linkTo(sidebar(page), ENTRIES_PATH);

  await leave.click();
  await expect(discardDialog(page).getByRole('paragraph')).toContainText(UNPOSTED);
  await expect(discardDialog(page).getByRole('paragraph')).toContainText(DISCARDED);
  await keepEditingButton(page).click();
  await expect(discardDialog(page)).toBeHidden();
  await expect(card).toContainText(NOT_YET_POSTED);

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
  await expect(conversation(page)).toContainText(REPLACED);

  await linkTo(sidebar(page), ENTRIES_PATH).click();

  await expect(page).toHaveURL(ENTRIES_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});
