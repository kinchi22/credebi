import { expect, test } from '@playwright/test';
import {
  ALREADY_POSTED,
  ASSISTANT_PATH,
  cardLine,
  cardStatus,
  editButton,
  endAccount,
  expectBookLines,
  expectInBooks,
  freshRef,
  main,
  MESSAGES,
  openAssistant,
  openCardEdit,
  post,
  postButton,
  propose,
  revokeAccess,
  NOT_YET_POSTED,
  POSTED,
} from './assistant';
import {
  amountShown,
  DAY,
  listedEntry,
  memoOf,
  openEntryForm,
  saveEdit,
  submitTwoLineEntry,
  twoLine,
} from './entries';
import { CONTACT_PATH, ENTRIES_PATH, ENTRIES_URL, loseServerActionReplies } from './routes';
import { linkTo } from './sidebar';

test('posts nothing until Post is pressed, whatever the message says', async ({ page }) => {
  await openAssistant(page);
  const [waiting, posted] = [freshRef(), freshRef()];
  const unposted = await propose(page, MESSAGES.pasted, waiting);
  const other = await propose(page, MESSAGES.lunch, posted);
  await expect(unposted).toContainText(NOT_YET_POSTED);

  await post(other);

  await expect(unposted).toContainText(NOT_YET_POSTED);
  await expectInBooks(page, waiting, 0, posted);
});

test('posts what the card shows, and marks the card as posted with a link to Entries', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.split, ref);
  const day = /\d{4}-\d{2}-\d{2}/.exec(await card.innerText())?.[0] ?? 'no day on the card';

  await expect(card).toContainText(NOT_YET_POSTED);

  await post(card);

  await expect(card).not.toContainText(NOT_YET_POSTED);
  await expect(postButton(card)).toHaveCount(0);
  await expect(editButton(card)).toHaveCount(0);
  await expect(card.and(page.locator(':focus')).or(card.locator(':focus'))).toHaveCount(1);
  await expectBookLines(ref, [
    ['credit', 'Credit card payable', 31_500],
    ['debit', 'Food', 30_000],
    ['debit', 'Transportation', 1500],
  ]);
  await linkTo(card, ENTRIES_PATH).click();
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

  await expect(cardStatus(card)).toHaveText(POSTED);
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
  const dialog = await openCardEdit(card);
  await dialog.getByLabel('Amount').fill('9500');
  await saveEdit(dialog);

  await postButton(card).click();

  await expect(card).toContainText(ALREADY_POSTED);
  await expect(linkTo(card, ENTRIES_PATH)).toBeVisible();
  await expectInBooks(page, ref, 1);
  await expectBookLines(ref, [
    ['credit', 'Cash', 9000],
    ['debit', 'Food', 9000],
  ]);
});

test('shows a refusal on the card with its values kept, and posts once they are fixed', async ({ page }) => {
  const identifier = await openAssistant(page);
  const ref = freshRef();
  const card = await propose(page, MESSAGES.lunch, ref);
  await endAccount(identifier, 'Food');

  await postButton(card).click();

  await expect(card.getByRole('alert')).toBeVisible();
  await expect(card).toContainText(NOT_YET_POSTED);
  await expect(cardLine(card, 'Food').first()).toContainText(amountShown('9,000'));
  const dialog = await openCardEdit(card);
  await dialog.getByLabel('Date').fill('2000-01-01');
  await saveEdit(dialog);
  await post(card);
  await expectInBooks(page, ref, 1);
});

test('posts nothing from a card once access is revoked, explains why, and leaves the entry form usable', async ({ page }) => {
  const identifier = await openAssistant(page);
  const [revoked, earlier] = [freshRef(), freshRef()];
  const first = await propose(page, MESSAGES.lunch, earlier);
  await post(first);
  const card = await propose(page, MESSAGES.lunch, revoked);
  await revokeAccess(identifier);

  await postButton(card).click();

  await expect(linkTo(main(page), CONTACT_PATH)).toBeVisible();
  await expectInBooks(page, revoked, 0, earlier);
  const other = await page.context().newPage();
  const form = await openEntryForm(other, 'Two-line mode');
  const memo = memoOf('Revoked');
  await submitTwoLineEntry(form, twoLine({ day: DAY, memo }));
  await expect(listedEntry(other, memo)).toHaveCount(1);
});
