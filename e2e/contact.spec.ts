import { expect, test } from '@playwright/test';
import { MESSAGE_LIMIT, confirmation, contactLink, messageField, refusal, sendButton } from './contact';
import { CONTACT_PATH, CONTACT_URL, SIGN_IN_URL } from './routes';
import { freshIdentifier, signIn, submitTestSignIn } from './session';

test('lets a signed-in User follow the Contact link in the Sidebar, send a message, see the confirmation and find the form empty', async ({
  page,
}) => {
  await signIn(page);

  await contactLink(page).click();
  await expect(page).toHaveURL(CONTACT_URL);
  await expect(contactLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(messageField(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);

  await messageField(page).fill('A question about my books');
  await sendButton(page).click();

  await expect(confirmation(page)).toBeVisible();
  await expect(refusal(page)).toHaveCount(0);
  await expect(messageField(page)).toHaveValue('');
});

test('refuses an empty message with its reason and no confirmation', async ({ page }) => {
  await signIn(page);
  await page.goto(CONTACT_PATH);

  await sendButton(page).click();

  await expect(refusal(page)).toBeVisible();
  await expect(refusal(page)).not.toBeEmpty();
  await expect(confirmation(page)).toHaveCount(0);
});

test('refuses a message made only of spaces with its reason and no confirmation', async ({ page }) => {
  await signIn(page);
  await page.goto(CONTACT_PATH);

  await messageField(page).fill('   ');
  await sendButton(page).click();

  await expect(refusal(page)).toBeVisible();
  await expect(refusal(page)).not.toBeEmpty();
  await expect(confirmation(page)).toHaveCount(0);
});

test('refuses a message over 5000 characters with a reason of its own and no confirmation', async ({ page }) => {
  await signIn(page);
  await page.goto(CONTACT_PATH);

  await sendButton(page).click();
  await expect(refusal(page)).toBeVisible();
  const emptyReason = (await refusal(page).innerText()).trim();

  await messageField(page).fill('a'.repeat(MESSAGE_LIMIT + 1));
  await sendButton(page).click();

  await expect(refusal(page)).not.toHaveText(emptyReason);
  await expect(refusal(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
});

test('sends a signed-out visitor from the contact page to sign in, and back once they do', async ({ page }) => {
  await page.goto(CONTACT_PATH);
  await expect(page).toHaveURL(SIGN_IN_URL);

  await submitTestSignIn(page, freshIdentifier());

  await expect(page).toHaveURL(CONTACT_URL);
  await expect(messageField(page)).toBeVisible();
});
