import { expect, type Locator, type Page } from '@playwright/test';

export const repeatedEntryDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Add the same entry again?', exact: true });

export const REPEATS_LATEST_PHRASE = 'most recent entry';

export async function repeatedEntryMessage(dialog: Locator): Promise<Locator> {
  await expect(dialog).toHaveAttribute('aria-describedby', /\S/);
  const id = (await dialog.getAttribute('aria-describedby')) ?? '';
  return dialog.locator(`[id="${id}"]`);
}

export const addAgainButton = (dialog: Locator): Locator =>
  dialog.getByRole('button', { name: 'Add again', exact: true });
