import { expect, test } from '@playwright/test';
import {
  ASSISTANT_PATH,
  CARD_STATES,
  cardOf,
  cards,
  cardStatus,
  editButton,
  freshRef,
  MESSAGES,
  openAssistantIn,
  post,
  postButton,
  propose,
  send,
  withRef,
} from './assistant';
import { ENTRY_FORM_NAMES } from './entries';
import { loseServerActionReplies } from './routes';

const LANGUAGES = [
  { language: 'en', message: MESSAGES.lunch },
  { language: 'ko', message: MESSAGES.korean },
  { language: 'ja', message: MESSAGES.japanese },
] as const;

for (const { language, message } of LANGUAGES) {
  test(`says on a card whether it is not yet posted, posted, already posted or replaced in ${language}`, async ({ page }) => {
    test.slow();
    await openAssistantIn(page, language);
    const states = CARD_STATES[language];
    const [posted, replaced, again] = [freshRef(), freshRef(), freshRef()];

    const first = await propose(page, message, posted, language);
    await expect(cardStatus(first)).toHaveText(states.notYetPosted);
    await post(first, language);
    await expect(cardStatus(first)).toHaveText(states.posted);
    await expect(first).not.toContainText(states.notYetPosted);

    await propose(page, message, replaced, language);
    await send(page, withRef(MESSAGES.correct, replaced), language);
    await expect(cards(page, language)).toHaveCount(3);
    const old = cards(page, language).nth(1);
    await expect(postButton(cardOf(page, replaced, language), language)).toBeVisible();
    await expect(postButton(old, language)).toHaveCount(0);
    await expect(cardStatus(old)).toHaveText(states.replaced);
    await expect(old).not.toContainText(states.notYetPosted);

    const card = await propose(page, message, again, language);
    const lost = await loseServerActionReplies(page, ASSISTANT_PATH);
    await postButton(card, language).click();
    await expect(card.getByRole('alert')).toBeVisible();
    lost.release();
    await editButton(card, language).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(ENTRY_FORM_NAMES[language].memo, { exact: true }).fill(`changed ${again}`);
    await dialog.locator('button[type="submit"]').filter({ visible: true }).click();
    await expect(dialog).toBeHidden();
    await postButton(card, language).click();

    await expect(cardStatus(card)).toHaveText(states.alreadyPosted);
    await expect(card).not.toContainText(states.notYetPosted);
  });
}
