import { expect, test } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { deleteListed, ENTRY_FORM_NAMES, openEditEntry, saveEdit } from './entries';
import { actionsOf, bulkRow } from './entry-focus';
import { SURFACES } from './entry-surfaces';
import { abortEveryReadAfterTheChange } from './routes';
import { entriesNotLoaded } from './section-states';

for (const surface of SURFACES) {
  test(`returns focus to Entry actions when the read after an edit fails in ${surface.name}`, async ({ page }) => {
    await surface.openBulk(page, 3);
    await surface.expectShown(page, memosFrom(2, 0));
    const dialog = await openEditEntry(bulkRow(page, surface, 1));
    await dialog.getByLabel(ENTRY_FORM_NAMES.en.memo).fill('Rewritten');
    await abortEveryReadAfterTheChange(page, surface.path);

    await saveEdit(dialog);

    await expect(entriesNotLoaded(page)).toBeVisible();
    await expect(actionsOf(page, surface, 1)).toBeFocused();
  });

  test(`returns focus to Entry actions when the read after a delete fails in ${surface.name}`, async ({ page }) => {
    await surface.openBulk(page, 3);
    await surface.expectShown(page, memosFrom(2, 0));
    await abortEveryReadAfterTheChange(page, surface.path);

    await deleteListed(bulkRow(page, surface, 1));

    await expect(entriesNotLoaded(page)).toBeVisible();
    await expect(actionsOf(page, surface, 1)).toBeFocused();
  });
}
