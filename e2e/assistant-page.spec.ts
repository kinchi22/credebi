import { expect, test, type Page } from '@playwright/test';
import {
  ASSISTANT,
  ASSISTANT_PATH,
  ASSISTANT_URL,
  contactLinkInMain,
  conversation,
  grantAccess,
  heading,
  main,
  messageBox,
  openAssistant,
  rowsOfUser,
  send,
  userIdOf,
} from './assistant';
import { legalHeading } from './legal-pages';
import { pageTitle } from './language';
import { ENTRIES_PATH, PRIVACY_PATH, SIGN_IN_URL } from './routes';
import { freshIdentifier, signIn, submitTestSignIn } from './session';
import { linkTo, menu, sidebar } from './sidebar';
import { deleteUser } from './user-deletion';
import { expectNoSidewaysScroll, PHONE } from './viewport';

const sidebarPaths = async (page: Page): Promise<readonly (string | null)[]> =>
  Promise.all((await sidebar(page).getByRole('link').all()).map((link) => link.getAttribute('href')));

test('explains to a User without access who it is open to, with a way to Contact and no message field', async ({ page }) => {
  await signIn(page);

  await page.goto(ASSISTANT_PATH);

  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveTitle(pageTitle(ASSISTANT.en.name));
  await expect(main(page)).toContainText(/selected users/i);
  await expect(contactLinkInMain(page)).toBeVisible();
  await expect(main(page).getByRole('textbox')).toHaveCount(0);
});

test('links the Assistant directly below Entries in the Sidebar for a User without access', async ({ page }) => {
  await signIn(page);

  const link = linkTo(sidebar(page), ASSISTANT_PATH);
  await expect(link).toHaveAccessibleName(ASSISTANT.en.name);
  const paths = await sidebarPaths(page);
  expect(paths.indexOf(ASSISTANT_PATH)).toBe(paths.indexOf(ENTRIES_PATH) + 1);

  await link.click();
  await expect(page).toHaveURL(ASSISTANT_URL);
  await expect(heading(page)).toBeVisible();
});

test('shows a User with access a message field, what is sent to Anthropic, and an empty conversation with examples', async ({ page }) => {
  await openAssistant(page);

  await expect(heading(page)).toBeVisible();
  await expect(main(page)).toContainText('Anthropic');
  await expect(main(page).locator(`a[href="${PRIVACY_PATH}"]`)).toBeVisible();
  await expect(conversation(page)).toBeAttached();
  const examples = main(page).getByRole('list', { name: ASSISTANT.en.examples, exact: true }).getByRole('button');
  await expect(examples).toHaveCount(3);

  const sentence = (await examples.first().innerText()).trim();
  await examples.first().click();

  await expect(messageBox(page)).toHaveValue(sentence);
  await expect(conversation(page)).not.toContainText(sentence);
});

test('keeps the conversation nowhere, so a reload starts it again', async ({ page }) => {
  await openAssistant(page);
  await send(page, 'Hello');
  await expect(conversation(page)).toContainText('I can record entries for you.');

  await page.reload();

  await expect(messageBox(page)).toBeVisible();
  await expect(conversation(page)).not.toContainText('Hello');
});

test('sends a signed-out visitor to sign in, and back once they do', async ({ page }) => {
  await page.goto(ASSISTANT_PATH);
  await expect(page).toHaveURL(SIGN_IN_URL);

  await submitTestSignIn(page, freshIdentifier());

  await expect(page).toHaveURL(ASSISTANT_URL);
  await expect(heading(page)).toBeVisible();
});

test('reaches the Assistant from the drawer at a narrow width', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(PHONE);

  await menu(page).click();
  await linkTo(sidebar(page), ASSISTANT_PATH).click();

  await expect(page).toHaveURL(ASSISTANT_URL);
  await expect(heading(page)).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test('deletes the access and the usage record with the User who deletes their data', async ({ page }) => {
  const identifier = freshIdentifier();
  await signIn(page, { identifier });
  await grantAccess(identifier);
  await page.goto(ASSISTANT_PATH);
  await send(page, 'Hello');
  await expect(conversation(page)).toContainText('I can record entries for you.');
  const userId = await userIdOf(identifier);
  expect(await rowsOfUser('assistant_access', userId)).toBe(1);
  expect(await rowsOfUser('assistant_messages', userId)).toBe(1);

  await deleteUser(page);

  expect(await rowsOfUser('assistant_access', userId)).toBe(0);
  expect(await rowsOfUser('assistant_messages', userId)).toBe(0);
});

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`names Anthropic in the Privacy policy in ${language}`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'locale', value: language, url: baseURL ?? '' }]);

    await page.goto(PRIVACY_PATH);

    await expect(legalHeading(page, language, 'privacy')).toBeVisible();
    await expect(main(page)).toContainText('Anthropic');
  });
}
