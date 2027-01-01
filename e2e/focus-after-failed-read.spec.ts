import { type Locator, type Page } from '@playwright/test';
import {
  addAccount,
  addGroup,
  confirmDelete,
  nameField,
  openAdd,
  openDelete,
  openEdit,
  openSettings,
  pressSave,
  showSettings,
  type Kind,
} from './accounts';
import { ADD_ANOTHER_NAME } from './dialog';
import { named, signInWithOpenBooks } from './focus-after-save';
import { connect, expect, test } from './oauth';
import { SETTINGS_PATH } from './routes';
import { injectFaults } from './section-faults';
import { sectionError, tryAgain } from './section-states';
import { connectionItems, revokeButton, revokeConnectionButton, revokeDialog } from './settings';
import { signIn } from './session';

const LISTED: readonly (readonly [kind: Kind, noun: string, add: typeof addAccount | typeof addGroup])[] = [
  ['account', 'Account', addAccount],
  ['group', 'Account group', addGroup],
];

async function expectTryAgainFocused(page: Page, dialog: Locator): Promise<void> {
  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(tryAgain(page)).toBeFocused();
}

for (const [kind, noun, add] of LISTED) {
  test(`focuses Try again when the read after adding an ${noun} fails`, async ({ page }) => {
    await openSettings(page);
    const dialog = await openAdd(page, 'Assets', kind);
    await nameField(dialog).fill(named('Added'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectTryAgainFocused(page, dialog);
  });

  test(`focuses Try again when the read after editing an ${noun} fails`, async ({ page }) => {
    await signInWithOpenBooks(page);
    const name = named('Before');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openEdit(page, 'Assets', name, kind);
    await nameField(dialog).fill(named('After'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectTryAgainFocused(page, dialog);
  });

  test(`focuses Try again when the read after deleting an ${noun} fails`, async ({ page }) => {
    await signInWithOpenBooks(page);
    const name = named('Doomed');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openDelete(page, 'Assets', name, kind);
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await confirmDelete(dialog);

    await expectTryAgainFocused(page, dialog);
  });
}

test('focuses Try again when the read after adding an Account with Add another fails', async ({ page }) => {
  await openSettings(page);
  const dialog = await openAdd(page, 'Assets', 'account');
  await nameField(dialog).fill(named('Added'));
  await dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true }).check();
  await injectFaults(page, { 'settings.accounts': 'fail' });

  await pressSave(dialog);

  await expectTryAgainFocused(page, dialog);
});

test('focuses Try again when the read after revoking a Connection fails', async ({ page, request, client }) => {
  await signIn(page);
  await connect(page, request, client);
  await page.goto(SETTINGS_PATH);
  await revokeConnectionButton(connectionItems(page, client.name), client.name).click();
  const dialog = revokeDialog(page);
  await expect(dialog).toBeVisible();
  await injectFaults(page, { 'settings.connections': 'fail' });

  await revokeButton(dialog).click();

  await expectTryAgainFocused(page, dialog);
});
