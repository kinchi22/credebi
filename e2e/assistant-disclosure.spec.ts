import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ANSWERS,
  conversation,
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
import { pressUntilFocused } from './language';
import { PHONE } from './viewport';

const SHORT_NOTICE_CHARACTERS = 160;

const notice = (page: Page): Locator => main(page).getByText(/Anthropic/).filter({ visible: true });

async function expectNoticeBesideTheComposer(page: Page): Promise<void> {
  await expect(notice(page)).toHaveCount(1);
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  const said = await notice(page).boundingBox();
  const field = await messageBox(page).boundingBox();
  const below = (said?.y ?? Number.NaN) - ((field?.y ?? Number.NaN) + (field?.height ?? Number.NaN));
  const above = (field?.y ?? Number.NaN) - ((said?.y ?? Number.NaN) + (said?.height ?? Number.NaN));
  expect(Math.max(below, above), 'the notice is next to the composer').toBeLessThanOrEqual(64);
}

async function expectWholeDisclosure(page: Page): Promise<void> {
  await expect(learnMore(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(privacyLink(page)).toBeVisible();
  await expect(main(page).getByText(/description/i)).toBeVisible();
  await expect(main(page).getByText(/date/i)).toBeVisible();
}

test('keeps a short notice beside the composer, before and after a conversation starts', async ({ page }) => {
  await openAssistant(page);
  await page.setViewportSize(PHONE);

  await expectNoticeBesideTheComposer(page);
  expect((await notice(page).innerText()).length).toBeLessThanOrEqual(SHORT_NOTICE_CHARACTERS);
  await expect(privacyLink(page)).toBeHidden();

  await send(page, LONG_MESSAGE);
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await scrollConversation(page, 'start');

  await expectNoticeBesideTheComposer(page);
});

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
  await pressUntilFocused(page, 'Tab', learnMore(page), 60);

  await page.keyboard.press('Enter');

  await expectWholeDisclosure(page);
  await pressUntilFocused(page, 'Tab', privacyLink(page), 60);
});

for (const language of ['ko', 'ja'] as const) {
  test(`shows the notice and opens the disclosure in ${language}`, async ({ page }) => {
    await openAssistantIn(page, language);
    const control = main(page).getByRole('button', { expanded: false });
    await expect(control).toHaveCount(1);
    await expect(notice(page)).toHaveCount(1);
    await expect(privacyLink(page)).toBeHidden();

    await control.click();

    await expect(main(page).getByRole('button', { expanded: true })).toHaveCount(1);
    await expect(privacyLink(page)).toBeVisible();
  });
}
