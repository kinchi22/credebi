import { type Locator, type Page } from '@playwright/test';

export const repeatedEntryDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Add the same entry again?', exact: true });

export const cancelButton = (dialog: Locator): Locator =>
  dialog.getByRole('button', { name: 'Cancel', exact: true });

export const addAgainButton = (dialog: Locator): Locator =>
  dialog.getByRole('button', { name: 'Add again', exact: true });
