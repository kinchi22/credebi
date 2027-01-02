import { expect, test } from '@playwright/test';
import {
  ANSWERS,
  ASSISTANT,
  cardLine,
  cards,
  conversation,
  editButton,
  MESSAGES,
  openAssistant,
  openAssistantIn,
  post,
  postButton,
  propose,
  send,
  withRef,
  freshRef,
  cardOf,
  cardStatus,
  expectInBooks,
  examples,
  heading,
  newConversation,
  pageLink,
  PROPOSALS_TALLER_THAN_SHORT,
  SHORT,
  showButton,
  strip,
  NOT_YET_POSTED,
  REPLACED,
  UNPOSTED,
} from './assistant';
import { amountShown, listedEntry } from './entries';
import { AHEAD_OF_THE_SERVER } from './date-presets';
import { CATALOGUE } from './language';
import {
  ENTRIES_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_WITHOUT_QUERY,
  SETTINGS_PATH,
  SETTINGS_URL,
} from './routes';
import { tryAgain } from './section-states';
import { linkTo, sidebar } from './sidebar';
import { LABELS as TRY_AGAIN } from './try-again';

const NOW = new Date('2026-03-10T11:00:00Z');
const TODAY = '2026-03-11';
const YESTERDAY = '2026-03-10';

test.describe('where the browser is a day ahead of UTC', () => {
  test.use({ timezoneId: AHEAD_OF_THE_SERVER });

  test('proposes one Entry dated the browser\'s today, shown whole on a card', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await openAssistant(page);
    const ref = freshRef();

    const card = await propose(page, MESSAGES.lunch, ref);

    await expect(cards(page)).toHaveCount(1);
    await expect(card).toHaveAccessibleName(/Lunch/);
    await expect(card).toContainText(NOT_YET_POSTED);
    await expect(card).toContainText(TODAY);
    await expect(card).toContainText('Lunch');
    await expect(card).toContainText(ref);
    await expect(cardLine(card, 'Food')).toContainText(ASSISTANT.en.debit);
    await expect(cardLine(card, 'Food')).toContainText(amountShown('9,000'));
    await expect(cardLine(card, 'Cash')).toContainText(ASSISTANT.en.credit);
    await expect(cardLine(card, 'Cash')).toContainText(amountShown('9,000'));
    await expect(editButton(card)).toBeVisible();
    await expect(postButton(card)).toBeVisible();
  });

  test('reads yesterday and a named day from the browser\'s calendar', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await openAssistant(page);

    const taxi = await propose(page, MESSAGES.taxi, freshRef());
    const dinner = await propose(page, MESSAGES.march, freshRef());

    await expect(taxi).toContainText(YESTERDAY);
    await expect(dinner).toContainText('2026-03-02');
  });
});

test('proposes a purchase split over several Accounts as one Entry', async ({ page }) => {
  await openAssistant(page);

  const card = await propose(page, MESSAGES.split, freshRef());

  await expect(cards(page)).toHaveCount(1);
  await expect(card.getByRole('listitem')).toHaveCount(3);
  for (const [account, side, amount] of [
    ['Food', ASSISTANT.en.debit, '30,000'],
    ['Transportation', ASSISTANT.en.debit, '1,500'],
    ['Credit card payable', ASSISTANT.en.credit, '31,500'],
  ] as const) {
    await expect(cardLine(card, account)).toContainText(side);
    await expect(cardLine(card, account)).toContainText(amountShown(amount));
  }
});

test('proposes several transactions in one message as separate Entries, each posted on its own', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();
  await send(page, withRef(MESSAGES.two, ref));
  await expect(cardOf(page, ref)).toHaveCount(2);
  const salary = cardOf(page, ref).filter({ hasText: 'Salary' });
  const coffee = cardOf(page, ref).filter({ hasText: 'Coffee' });
  await expect(cardLine(salary, 'Bank deposits')).toContainText(amountShown('3,000,000'));
  await expect(cardLine(coffee, 'Credit card payable')).toContainText(amountShown('4,500'));

  await post(salary);

  await expect(coffee).toContainText(NOT_YET_POSTED);
  await expectInBooks(page, ref, 1);
  const books = await page.context().newPage();
  await books.goto(ENTRIES_PATH);
  await expect(listedEntry(books, ref)).toContainText('Salary');
  await expect(listedEntry(books, ref)).not.toContainText('Coffee');
});

test('asks for a missing amount and proposes once it is given', async ({ page }) => {
  await openAssistant(page);
  const ref = freshRef();

  await send(page, withRef(MESSAGES.noAmount, ref));
  await expect(conversation(page)).toContainText(ANSWERS.noAmount);
  await expect(cards(page)).toHaveCount(0);

  await send(page, MESSAGES.amount);

  await expect(cardLine(cardOf(page, ref), 'Food')).toContainText(amountShown('9,000'));
});

test('says that no Account fits, links to Settings, and proposes nothing', async ({ page }) => {
  await openAssistant(page);

  await send(page, MESSAGES.noAccount);

  await expect(conversation(page)).toContainText(ANSWERS.noAccount);
  await expect(cards(page)).toHaveCount(0);
  await expect(pageLink(page, SETTINGS_PATH)).toHaveAccessibleName(CATALOGUE.en.settings);
  await pageLink(page, SETTINGS_PATH).click();
  await expect(page).toHaveURL(SETTINGS_URL);
});

test('says what it cannot do yet and where to do it', async ({ page }) => {
  await openAssistant(page);

  await send(page, MESSAGES.outOfScope);

  await expect(conversation(page)).toContainText(ANSWERS.outOfScope);
  await expect(cards(page)).toHaveCount(0);
  await expect(pageLink(page, INCOME_STATEMENT_PATH)).toHaveAccessibleName('Income statement');
  await pageLink(page, INCOME_STATEMENT_PATH).click();
  await expect(page).toHaveURL(INCOME_STATEMENT_WITHOUT_QUERY);
});

const LANGUAGES = [
  { language: 'ko', message: MESSAGES.korean, answer: ANSWERS.korean, title: '\uC810\uC2EC', debit: '\uC2DD\uBE44', credit: '\uD604\uAE08', amount: '9,000' },
  { language: 'ja', message: MESSAGES.japanese, answer: ANSWERS.japanese, title: '\u663C\u98DF', debit: '\u98DF\u8CBB', credit: '\u73FE\u91D1', amount: '900' },
] as const;

for (const { language, message, answer, title, debit, credit, amount } of LANGUAGES) {
  test(`converses, proposes and posts in ${language}`, async ({ page }) => {
    await openAssistantIn(page, language);
    const ref = freshRef();

    const card = await propose(page, message, ref, language);

    await expect(conversation(page, language)).toContainText(answer);
    await expect(card).toContainText(title);
    await expect(cardLine(card, debit)).toContainText(ASSISTANT[language].debit);
    await expect(cardLine(card, debit)).toContainText(amountShown(amount));
    await expect(cardLine(card, credit)).toContainText(ASSISTANT[language].credit);
    await expect(editButton(card, language)).toBeVisible();
    await expect(cardStatus(card)).toHaveText(/\S/);

    await post(card, language);
    await expectInBooks(page, ref, 1);
  });
}

const ANY_TEXT = /\S/;

const CHECKED_WORDING = {
  en: { replaced: REPLACED, unposted: UNPOSTED },
  ko: { replaced: ANY_TEXT, unposted: ANY_TEXT },
  ja: { replaced: ANY_TEXT, unposted: ANY_TEXT },
} as const;

for (const { language, message } of [{ language: 'en', message: MESSAGES.lunch }, ...LANGUAGES] as const) {
  test(`names the page and its controls in ${language}`, async ({ page }) => {
    test.slow();
    await openAssistantIn(page, language);
    const ref = freshRef();
    await expect(heading(page, language)).toBeVisible();
    await expect(examples(page, language)).toHaveCount(3);

    await send(page, withRef(MESSAGES.providerDown, freshRef()), language);
    await expect(tryAgain(page, TRY_AGAIN[language])).toBeVisible();
    await propose(page, message, ref, language);
    await send(page, withRef(MESSAGES.correct, ref), language);
    const old = cards(page, language).first();
    await expect(postButton(old, language)).toHaveCount(0);
    await expect(linkTo(old, ENTRIES_PATH)).toHaveCount(0);
    await expect(cardStatus(old)).toHaveText(CHECKED_WORDING[language].replaced);
    for (let proposal = 0; proposal < PROPOSALS_TALLER_THAN_SHORT - 1; proposal += 1) await propose(page, message, freshRef(), language);
    await page.setViewportSize(SHORT);

    await expect(strip(page, language)).toBeVisible();
    await expect(showButton(page, language)).toBeVisible();
    await expect(newConversation(page, language)).toBeVisible();

    await linkTo(sidebar(page, language), ENTRIES_PATH).click();

    const asked = page.getByRole('dialog', { name: ASSISTANT[language].discardTitle, exact: true });
    await expect(asked.getByRole('paragraph')).toHaveText(CHECKED_WORDING[language].unposted);
  });
}

for (const { language } of LANGUAGES) {
  test(`names a linked page in ${language}`, async ({ page }) => {
    await openAssistantIn(page, language);

    await send(page, MESSAGES.noAccount, language);

    await expect(
      conversation(page, language).getByRole('link', { name: CATALOGUE[language].settings, exact: true }),
    ).toHaveAttribute('href', SETTINGS_PATH);
  });
}
