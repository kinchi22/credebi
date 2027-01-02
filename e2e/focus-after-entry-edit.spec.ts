import { expect, test, type Locator, type Page } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { discardDialog } from './dialog';
import {
  dateField,
  ENTRY_FORM_NAMES,
  entryMenuButton,
  openEditEntry,
  SAVE_NAME,
  SAVING_NAME,
  saveEdit,
  submit,
} from './entries';
import { actionsOf, BULK_ENTRY_DAY, bulkRow } from './entry-focus';
import { ENTRY_LOG, ENTRY_SEARCH, SURFACES_AND_COLD_VISIT, type Surface } from './entry-surfaces';
import { memoField } from './entry-templates';
import { holdServerActions } from './routes';

const SHORT_WINDOW = { width: 1280, height: 480 } as const;

const ENOUGH_TO_SCROLL = 20;

const LATER_DAY = '2026-01-02';

const rewritten = (index: number): string => `Rewritten ${String(index)}`;

const rewrittenActions = (page: Page, surface: Surface, index: number): Locator =>
  entryMenuButton(surface.entry(page, { day: BULK_ENTRY_DAY, memo: rewritten(index) }));

async function rewriteMemo(page: Page, surface: Surface, index: number): Promise<void> {
  const dialog = await openEditEntry(bulkRow(page, surface, index));
  await dialog.getByLabel(ENTRY_FORM_NAMES.en.memo).fill(rewritten(index));
  await saveEdit(dialog);
}

for (const surface of SURFACES_AND_COLD_VISIT) {
  test(`focuses Entry actions on the row of an edited Entry in ${surface.name}`, async ({ page }) => {
    await surface.openBulk(page, 3);
    await surface.expectShown(page, memosFrom(2, 0));

    await rewriteMemo(page, surface, 1);

    await surface.expectShown(page, [...memosFrom(2, 2), rewritten(1), ...memosFrom(0, 0)]);
    await expect(rewrittenActions(page, surface, 1)).toBeFocused();
  });
}

test('focuses Entry actions on the row of an Entry that a new day moved in Entry search, and brings the row into view', async ({ page }) => {
  await page.setViewportSize(SHORT_WINDOW);
  const newest = ENOUGH_TO_SCROLL - 1;
  await ENTRY_SEARCH.openBulk(page, ENOUGH_TO_SCROLL);
  await ENTRY_SEARCH.expectShown(page, memosFrom(newest, 0));
  await actionsOf(page, ENTRY_SEARCH, 0).scrollIntoViewIfNeeded();
  await expect(actionsOf(page, ENTRY_SEARCH, newest)).not.toBeInViewport();

  const dialog = await openEditEntry(bulkRow(page, ENTRY_SEARCH, 0));
  await dateField(dialog).fill(LATER_DAY);
  await saveEdit(dialog);

  await ENTRY_SEARCH.expectShown(page, [...memosFrom(0, 0), ...memosFrom(newest, 1)]);
  await expect(actionsOf(page, ENTRY_SEARCH, 0)).toBeFocused();
  await expect(actionsOf(page, ENTRY_SEARCH, 0)).toBeInViewport({ ratio: 1 });
});

test('focuses Entry actions on the edited row when Discard unsaved changes? was open as the save succeeded', async ({ page }) => {
  await ENTRY_LOG.openBulk(page, 3);
  await ENTRY_LOG.expectShown(page, memosFrom(2, 0));
  const dialog = await openEditEntry(bulkRow(page, ENTRY_LOG, 1));
  await memoField(dialog).fill(rewritten(1));
  const saving = await holdServerActions(page, ENTRY_LOG.path);
  await submit(dialog, SAVE_NAME);
  await expect(dialog.getByRole('button', { name: SAVING_NAME, exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(discardDialog(page)).toBeVisible();

  saving.release();

  await expect(dialog).toBeHidden();
  await expect(discardDialog(page)).toBeHidden();
  await ENTRY_LOG.expectShown(page, [...memosFrom(2, 2), rewritten(1), ...memosFrom(0, 0)]);
  await expect(rewrittenActions(page, ENTRY_LOG, 1)).toBeFocused();
});
