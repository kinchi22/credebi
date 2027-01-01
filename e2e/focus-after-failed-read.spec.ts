import { type Locator, type Page } from '@playwright/test';
import {
  confirmDelete,
  nameField,
  openAdd,
  openDelete,
  openEdit,
  openSettings,
  pressSave,
  ROW_KINDS,
  showSettings,
} from './accounts';
import { ADD_ANOTHER_NAME } from './dialog';
import { uniqueTitle } from './entry-templates';
import { signInWithOpenBooks } from './focus-after-save';
import { expect, test } from './oauth';
import { injectFaults } from './section-faults';
import { expectClosedWithSectionError, tryAgain } from './section-states';
import { askToRevoke } from './revoking';
import { revokeButton } from './settings';

async function expectTryAgainFocused(page: Page, dialog: Locator): Promise<void> {
  await expectClosedWithSectionError(page, dialog);
  await expect(tryAgain(page)).toBeFocused();
}

for (const [kind, noun, add] of ROW_KINDS) {
  test(`focuses Try again when the read after adding an ${noun} fails`, async ({ page }) => {
    await openSettings(page);
    const dialog = await openAdd(page, 'Assets', kind);
    await nameField(dialog).fill(uniqueTitle('Added'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectTryAgainFocused(page, dialog);
  });

  test(`focuses Try again when the read after editing an ${noun} fails`, async ({ page }) => {
    await signInWithOpenBooks(page);
    const name = uniqueTitle('Before');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openEdit(page, 'Assets', name, kind);
    await nameField(dialog).fill(uniqueTitle('After'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectTryAgainFocused(page, dialog);
  });

  test(`focuses Try again when the read after deleting an ${noun} fails`, async ({ page }) => {
    await signInWithOpenBooks(page);
    const name = uniqueTitle('Doomed');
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
  await nameField(dialog).fill(uniqueTitle('Added'));
  await dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true }).check();
  await injectFaults(page, { 'settings.accounts': 'fail' });

  await pressSave(dialog);

  await expectTryAgainFocused(page, dialog);
});

test('focuses Try again when the read after revoking a Connection fails', async ({ page, request, client }) => {
  const { dialog } = await askToRevoke(page, request, client);
  await injectFaults(page, { 'settings.connections': 'fail' });

  await revokeButton(dialog).click();

  await expectTryAgainFocused(page, dialog);
});
