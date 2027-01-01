import { type Locator, type Page } from '@playwright/test';
import { addAccount, confirmDelete, openDelete, showSettings } from './accounts';
import { uniqueTitle } from './entry-templates';
import {
  assetsOf,
  deleteButton,
  expectGone,
  expectOwnOrder,
  signInWithOpenBooks,
} from './focus-after-save';
import { expect, test } from './oauth';
import { injectFaults } from './section-faults';
import { expectClosedWithSectionError, sectionError, tryAgain } from './section-states';
import { askToRevoke } from './revoking';
import { revokeButton, startConnectingButton } from './settings';
import { waitFrames } from './viewport';

const FRAMES_FOR_THE_PAGE_TO_MOVE_FOCUS = 30;

async function expectOnlySectionFailed(page: Page, dialog: Locator, name: string): Promise<void> {
  await expectClosedWithSectionError(page, dialog);
  await expect(sectionError(page).getByRole('heading', { name, exact: true })).toBeVisible();
}

test('focuses Delete on the neighbouring row, not Try again, when an Account is deleted and the Connections section cannot be read', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const below = uniqueTitle('Below');
  await addAccount(page, 'Assets', { name: doomed });
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, below]);
  const dialog = await openDelete(page, 'Assets', doomed);
  await injectFaults(page, { 'settings.connections': 'fail' });

  await confirmDelete(dialog);

  await expectOnlySectionFailed(page, dialog, 'Connections');
  await expectGone(assetsOf(page), doomed);
  await waitFrames(page, FRAMES_FOR_THE_PAGE_TO_MOVE_FOCUS);
  await expect(tryAgain(page)).not.toBeFocused();
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});

test("focuses the empty state's primary button, not Try again, when a Connection is revoked and the Accounts section cannot be read", async ({ page, request, client }) => {
  const { item, dialog } = await askToRevoke(page, request, client);
  await injectFaults(page, { 'settings.accounts': 'fail' });

  await revokeButton(dialog).click();

  await expectOnlySectionFailed(page, dialog, 'Accounts');
  await expect(item).toHaveCount(0);
  await waitFrames(page, FRAMES_FOR_THE_PAGE_TO_MOVE_FOCUS);
  await expect(tryAgain(page)).not.toBeFocused();
  await expect(startConnectingButton(page)).toBeFocused();
});
