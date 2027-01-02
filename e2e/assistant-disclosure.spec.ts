import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ANSWERS,
  conversation,
  DISCLOSED,
  learnMore,
  LONG_MESSAGE,
  main,
  messageBox,
  openAssistant,
  openAssistantIn,
  privacyLink,
  send,
  scrollConversation,
} from './assistant';
import { boxOf } from './accounts';
import { tabTo, type Language } from './language';
import { PHONE, WIDE } from './viewport';

const SHORT_NOTICE_CHARACTERS = 160;

const notice = (page: Page): Locator => main(page).getByText(/Anthropic/).filter({ visible: true });

async function expectNoticeBesideTheComposer(page: Page): Promise<void> {
  await expect(notice(page)).toHaveCount(1);
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  const said = await boxOf(notice(page), 'the notice');
  const field = await boxOf(messageBox(page), 'the message field');
  const below = said.y - (field.y + field.height);
  const above = field.y - (said.y + said.height);
  expect(Math.max(below, above), 'the notice is next to the composer').toBeLessThanOrEqual(64);
}

async function expectDisclosed(page: Page, language: Language): Promise<void> {
  await expect(privacyLink(page)).toBeVisible();
  const disclosure = privacyLink(page).locator('xpath=..');
  for (const kind of DISCLOSED[language]) await expect(disclosure).toContainText(kind);
}

async function expectWholeDisclosure(page: Page): Promise<void> {
  await expect(learnMore(page)).toHaveAttribute('aria-expanded', 'true');
  await expectDisclosed(page, 'en');
}

for (const { name, viewport } of [
  { name: 'at a phone width', viewport: PHONE },
  { name: 'at a desktop width', viewport: WIDE },
]) {
  test(`keeps a short notice beside the composer, before and after a conversation starts, ${name}`, async ({ page }) => {
    await openAssistant(page);
    await page.setViewportSize(viewport);

    await expectNoticeBesideTheComposer(page);
    expect((await notice(page).innerText()).length).toBeLessThanOrEqual(SHORT_NOTICE_CHARACTERS);
    await expect(privacyLink(page)).toBeHidden();

    await send(page, LONG_MESSAGE);
    await expect(conversation(page)).toContainText(ANSWERS.unmatched);
    await scrollConversation(page, 'start');

    await expectNoticeBesideTheComposer(page);
  });
}

test('opens and closes the whole disclosure with the Privacy policy link by pointer', async ({ page }) => {
  await openAssistant(page);
  await expect(learnMore(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(privacyLink(page)).toBeHidden();

  await learnMore(page).click();
  await expectWholeDisclosure(page);

  await learnMore(page).click();
  await expect(learnMore(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(privacyLink(page)).toBeHidden();
});

test('opens the whole disclosure and reaches the Privacy policy link by keyboard', async ({ page }) => {
  await openAssistant(page);
  await messageBox(page).focus();
  await tabTo(page, learnMore(page));

  await page.keyboard.press('Enter');

  await expectWholeDisclosure(page);
  await tabTo(page, privacyLink(page));
});

for (const language of ['ko', 'ja'] as const) {
  test(`shows the notice and opens the whole disclosure in ${language}`, async ({ page }) => {
    await openAssistantIn(page, language);
    const control = main(page).getByRole('button', { expanded: false });
    await expect(control).toHaveCount(1);
    await expect(notice(page)).toHaveCount(1);
    await expect(privacyLink(page)).toBeHidden();

    await control.click();

    await expect(main(page).getByRole('button', { expanded: true })).toHaveCount(1);
    await expectDisclosed(page, language);
  });
}
