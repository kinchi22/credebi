import { randomUUID } from 'node:crypto';
import { addAccount, OLD_WALLET, showSettings } from './accounts';
import { AMOUNT, DAY, entries, listedEntry, postEntries } from './entries';
import { expectChartInSettings, INITIAL_CHART } from './initial-chart';
import { expectLandingPageIn } from './landing';
import { expectUnauthorized, listTools, mcpPost } from './mcp';
import { connect, expect, expectInvalidGrant, originOf, refreshWith, test } from './oauth';
import { ENTRIES_URL, SIGN_IN_URL } from './routes';
import { BOOKS_OPEN, freshIdentifier, signIn } from './session';
import { entryFormModeChoice, setEntryFormMode } from './settings';
import {
  cancelButton,
  deleteAllButton,
  deleteEverythingButton,
  deletionSection,
  deleteUser,
  emailOf,
  openDeletionDialog,
} from './user-deletion';

test('shows the Confirmation dialog with the User\'s email when `Delete all my data` is pressed, and changes nothing when it is cancelled', async ({ page }) => {
  const identifier = freshIdentifier();
  await signIn(page, { identifier });
  await page.goto('/settings');
  await expect(deletionSection(page)).toBeVisible();
  const dialog = await openDeletionDialog(page);

  await expect(dialog).toContainText(emailOf(identifier));
  await cancelButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(deleteAllButton(page)).toBeVisible();
  await page.goto('/entries');
  await expect(page).toHaveURL(ENTRIES_URL);
  await expect(entries(page)).toBeVisible();
});

test('deletes the User when `Delete everything` is pressed, lands on the Landing page signed out', async ({ page }) => {
  await signIn(page);
  const dialog = await openDeletionDialog(page);

  await deleteEverythingButton(dialog).click();

  await expect(page).toHaveURL(/\/$/);
  await expectLandingPageIn(page, 'en');
  await page.goto('/entries');
  await expect(page).toHaveURL(SIGN_IN_URL);
});

test('signs out another browser signed in as the deleted User at its next request', async ({ page, browser }) => {
  const identifier = freshIdentifier();
  await signIn(page, { identifier });
  const other = await browser.newContext();
  try {
    const otherPage = await other.newPage();
    await signIn(otherPage, { identifier });
    await otherPage.goto('/settings');
    await expect(deleteAllButton(otherPage)).toBeVisible();

    await deleteUser(page);

    await otherPage.goto('/entries');
    await expect(otherPage).toHaveURL(SIGN_IN_URL);
  } finally {
    await other.close();
  }
});

test('starts a new User with no Entries, the initial Chart of accounts and default Settings when the same identifier signs in again', async ({ page }) => {
  const identifier = freshIdentifier();
  const memo = `Lunch ${randomUUID()}`;
  await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [{ day: DAY, memo, debitAccount: 'Food', creditAccount: 'Cash', amount: AMOUNT }]);
  await addAccount(page, 'Assets', { name: OLD_WALLET.added, activeFrom: BOOKS_OPEN });
  await setEntryFormMode(page, 'Multi-line mode');
  await page.goto('/entries');
  await expect(listedEntry(page, memo)).toBeVisible();

  await deleteUser(page);
  await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });

  await page.goto('/entries');
  await expect(entries(page)).toBeVisible();
  await expect(page.getByTestId('entry')).toHaveCount(0);
  await showSettings(page);
  await expectChartInSettings(page, 'en', INITIAL_CHART.en);
  await expect(entryFormModeChoice(page, 'Two-line mode')).toBeChecked();
  await expect(entryFormModeChoice(page, 'Multi-line mode')).not.toBeChecked();
});

test('refuses the Access token of an MCP client connected before the deletion with 401 and its refresh token with `invalid_grant`', async ({ page, request, baseURL, client }) => {
  await signIn(page);
  const { authorization, tokens } = await connect(page, request, client);
  expect(await listTools(request, tokens.accessToken)).not.toEqual([]);

  await deleteUser(page);

  await expectUnauthorized(await mcpPost(request, tokens.accessToken, 'tools/list'), originOf(baseURL));
  await expectInvalidGrant(await refreshWith(request, authorization.clientId, tokens.refreshToken));
});
