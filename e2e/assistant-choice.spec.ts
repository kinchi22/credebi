import { expect, test, type Page } from '@playwright/test';
import {
  accountOption,
  accountOptions,
  ANSWERS,
  cardLine,
  cardOf,
  cards,
  conversation,
  freshRef,
  messageBox,
  MESSAGES,
  openAssistant,
  send,
  withRef,
} from './assistant';
import { amountShown } from './entries';
import { pressUntilFocused } from './language';
import { sectionError, tryAgain } from './section-states';

const OFFERED = ['Cash', 'Bank deposits', 'Credit card payable'];

test('offers the Accounts to choose from, and proposes with the one pressed', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await send(page, withRef(MESSAGES.which, ref));
  await expect(conversation(page)).toContainText(ANSWERS.question);
  await expect(accountOptions(page).getByRole('button')).toHaveText(OFFERED);
  await expect(cards(page)).toHaveCount(0);

  await accountOption(page, 'Cash').click();

  await expect(cardLine(cardOf(page, ref), 'Cash')).toContainText(amountShown('9,000'));
  await expect(cardLine(cardOf(page, ref), 'Food')).toContainText(amountShown('9,000'));
});

test('takes the Account choice from the keyboard', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await send(page, withRef(MESSAGES.which, ref));
  await expect(accountOption(page, 'Cash')).toBeVisible();
  await messageBox(page).focus();
  await pressUntilFocused(page, 'Shift+Tab', accountOption(page, 'Cash'), 30);

  await page.keyboard.press('Enter');

  await expect(cardOf(page, ref)).toHaveCount(1);
  await expect(cardLine(cardOf(page, ref), 'Cash')).toContainText(amountShown('9,000'));
});

test('takes the answer in words instead of the choice', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await send(page, withRef(MESSAGES.which, ref));
  await expect(accountOption(page, 'Cash')).toBeVisible();

  await send(page, MESSAGES.withCash);

  await expect(cardLine(cardOf(page, ref), 'Cash')).toContainText(amountShown('9,000'));
});

test('proposes what is clear while asking about the rest', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();

  await send(page, withRef(MESSAGES.partial, ref));

  await expect(cardOf(page, ref)).toHaveCount(1);
  await expect(cardOf(page, ref)).toContainText('Coffee');
  await expect(accountOption(page, 'Cash')).toBeVisible();
});

for (const { name, message } of [
  { name: 'an unknown component', message: MESSAGES.screenUnknown },
  { name: 'a missing child', message: MESSAGES.screenMissing },
  { name: 'a link to a page outside the list', message: MESSAGES.screenUnknownPage },
]) {
  test(`shows the failure message, and no part of the screen, when the screen has ${name}`, async ({ page }) => {
    await openAssistant(page);

    await send(page, withRef(message, freshRef()));

    await expect(sectionError(page)).toHaveText(/\S/);
    await expect(tryAgain(page)).toBeVisible();
    await expect(conversation(page)).not.toContainText(ANSWERS.question);
    await expect(accountOptions(page)).toHaveCount(0);
    await expect(conversation(page).getByRole('link')).toHaveCount(0);
  });
}

test('draws the screen the model gets right on a second try', async ({ page }) => {
  await openAssistant(page);

  await send(page, withRef(MESSAGES.screenRetry, freshRef()));

  await expect(conversation(page)).toContainText(ANSWERS.question);
  await expect(accountOption(page, 'Cash')).toBeVisible();
  await expect(sectionError(page)).toHaveCount(0);
});

for (const { way, answer } of [
  { way: 'by a press', answer: (page: Page) => accountOption(page, 'Cash').click() },
  { way: 'in words', answer: (page: Page) => send(page, MESSAGES.withCash) },
]) {
  test(`leaves a screen answered ${way} no longer usable`, async ({ page }) => {
    await openAssistant(page);
    const ref = freshRef();
    await send(page, withRef(MESSAGES.which, ref));
    await expect(accountOptions(page).getByRole('button', { disabled: false })).toHaveCount(OFFERED.length);

    await answer(page);

    await expect(cardOf(page, ref)).toHaveCount(1);
    await expect(accountOptions(page).getByRole('button', { disabled: false })).toHaveCount(0);
  });
}
