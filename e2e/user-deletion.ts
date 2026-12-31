import { expect, type Locator, type Page } from '@playwright/test';
import { SETTINGS_PATH } from './routes';
import { CANCEL_NAME } from './dialog';

export const TEST_EMAIL_DOMAIN = 'test.invalid';

export const emailOf = (identifier: string): string => `${identifier}@${TEST_EMAIL_DOMAIN}`;

export const deletionSection = (page: Page): Locator =>
  page.getByRole('region', { name: 'Delete your data', exact: true });

export const deleteAllButton = (page: Page): Locator =>
  deletionSection(page).getByRole('button', { name: 'Delete data', exact: true });

export const deletionDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Delete all your data', exact: true });

export const cancelButton = (dialog: Locator): Locator =>
  dialog.getByRole('button', { name: CANCEL_NAME, exact: true });

export const deleteEverythingButton = (dialog: Locator): Locator =>
  dialog.getByRole('button', { name: 'Delete everything', exact: true });

export async function openDeletionDialog(page: Page): Promise<Locator> {
  await page.goto(SETTINGS_PATH);
  await deleteAllButton(page).click();
  const dialog = deletionDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function deleteUser(page: Page): Promise<void> {
  const dialog = await openDeletionDialog(page);
  await deleteEverythingButton(dialog).click();
  await expect(page).toHaveURL(/\/$/);
}
