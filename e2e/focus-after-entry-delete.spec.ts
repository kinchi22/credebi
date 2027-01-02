import { expect, test } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { deleteButton, deleteListed, openDelete } from './entries';
import { actionsOf, bulkRow } from './entry-focus';
import { ENTRY_LOG, ENTRY_SEARCH } from './entry-surfaces';

test('focuses Entry actions on the row below after an Entry between two others is deleted in the Entry log', async ({ page }) => {
  await ENTRY_LOG.openBulk(page, 3);
  await ENTRY_LOG.expectShown(page, memosFrom(2, 0));

  await deleteListed(bulkRow(page, ENTRY_LOG, 1));

  await ENTRY_LOG.expectShown(page, [...memosFrom(2, 2), ...memosFrom(0, 0)]);
  await expect(actionsOf(page, ENTRY_LOG, 0)).toBeFocused();
});

test('focuses Entry actions on the row above after the last Entry shown is deleted in the Entry log', async ({ page }) => {
  await ENTRY_LOG.openBulk(page, 3);
  await ENTRY_LOG.expectShown(page, memosFrom(2, 0));

  await deleteListed(bulkRow(page, ENTRY_LOG, 0));

  await ENTRY_LOG.expectShown(page, memosFrom(2, 1));
  await expect(actionsOf(page, ENTRY_LOG, 1)).toBeFocused();
});

test('focuses Entry actions on the next row below in the Entry log when neighbouring rows were deleted elsewhere too', async ({ page }) => {
  await ENTRY_LOG.openBulk(page, 7);
  await ENTRY_LOG.expectShown(page, memosFrom(6, 0));
  const dialog = await openDelete(bulkRow(page, ENTRY_LOG, 4));
  const other = await page.context().newPage();
  await other.goto('/entries');
  for (const index of [5, 3]) {
    await deleteListed(bulkRow(other, ENTRY_LOG, index));
    await expect(bulkRow(other, ENTRY_LOG, index)).toHaveCount(0);
  }
  await other.close();

  await deleteButton(dialog).click();

  await expect(dialog).toBeHidden();
  await ENTRY_LOG.expectShown(page, [...memosFrom(6, 6), ...memosFrom(2, 0)]);
  await expect(actionsOf(page, ENTRY_LOG, 2)).toBeFocused();
});

test('focuses the page heading after the only Entry is deleted in the Entry log', async ({ page }) => {
  await ENTRY_LOG.openBulk(page, 1);
  await ENTRY_LOG.expectShown(page, memosFrom(0, 0));

  await deleteListed(bulkRow(page, ENTRY_LOG, 0));

  await expect(ENTRY_LOG.empty(page)).toBeVisible();
  await expect(ENTRY_LOG.heading(page)).toBeFocused();
});

test('focuses Entry actions on the row below after an Entry is deleted in Entry search', async ({ page }) => {
  await ENTRY_SEARCH.openBulk(page, 3);
  await ENTRY_SEARCH.expectShown(page, memosFrom(2, 0));

  await deleteListed(bulkRow(page, ENTRY_SEARCH, 1));

  await ENTRY_SEARCH.expectShown(page, [...memosFrom(2, 2), ...memosFrom(0, 0)]);
  await expect(actionsOf(page, ENTRY_SEARCH, 0)).toBeFocused();
});

test('focuses the page heading after the only result is deleted in Entry search', async ({ page }) => {
  await ENTRY_SEARCH.openBulk(page, 1);
  await ENTRY_SEARCH.expectShown(page, memosFrom(0, 0));

  await deleteListed(bulkRow(page, ENTRY_SEARCH, 0));

  await expect(ENTRY_SEARCH.empty(page)).toBeVisible();
  await expect(ENTRY_SEARCH.heading(page)).toBeFocused();
});
