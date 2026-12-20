import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  deleteDialog,
  editDialog,
  entryMenu,
  entryMenuButton,
  entryMenuItem,
  openEntryMenu,
} from './entries';
import { ENTRY_LOG, ENTRY_SEARCH, type Surface } from './entry-surfaces';
import { saveAsDialog, SAVE_AS_FREQUENT_ENTRY } from './entry-templates';
import { arrowDownTo } from './language';
import { clearButton, entries3, openWith, sheet, twoLineOf } from './select-entries';
import { entryMemo } from './entry-density';

const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];

for (const surface of SURFACES) {
  test.describe(surface.name, () => {
    test('puts Edit, Save as frequent entry and Delete behind one menu button, with no Edit or Delete button on the row', async ({ page }) => {
      const { first } = entries3(randomUUID());
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000')]);
      const entry = surface.entry(page, first);

      await expect(entryMenuButton(entry)).toBeVisible();
      await expect(entryMenuButton(entry)).toHaveAccessibleName('Entry actions');
      await expect(entry.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
      await expect(entry.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
      await expect(entryMenu(page)).toBeHidden();

      const menu = await openEntryMenu(entry);

      await expect(menu.getByRole('menuitem')).toHaveText(['Edit', SAVE_AS_FREQUENT_ENTRY, 'Delete']);
    });

    test('opens Edit entry from the menu and returns focus to the menu button when it closes', async ({ page }) => {
      const { first } = entries3(randomUUID());
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000')]);
      const entry = surface.entry(page, first);

      await openEntryMenu(entry);
      await entryMenuItem(page, 'Edit').click();
      await expect(editDialog(page)).toBeVisible();
      await page.keyboard.press('Escape');

      await expect(editDialog(page)).toBeHidden();
      await expect(entryMenuButton(entry)).toBeFocused();
    });

    test('opens Delete entry from the menu and returns focus to the menu button when it is cancelled', async ({ page }) => {
      const { first } = entries3(randomUUID());
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000')]);
      const entry = surface.entry(page, first);

      await openEntryMenu(entry);
      await entryMenuItem(page, 'Delete').click();
      const dialog = deleteDialog(page);
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();

      await expect(dialog).toBeHidden();
      await expect(entryMenuButton(entry)).toBeFocused();
    });

    test('is used by keyboard: Enter opens it, the arrows move through its items, Enter chooses one, and Escape closes it with focus back on its button', async ({ page }) => {
      const { first } = entries3(randomUUID());
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000')]);
      const entry = surface.entry(page, first);

      await entryMenuButton(entry).focus();
      await page.keyboard.press('Enter');
      await expect(entryMenu(page)).toBeVisible();
      await arrowDownTo(page, entryMenuItem(page, SAVE_AS_FREQUENT_ENTRY));
      await arrowDownTo(page, entryMenuItem(page, 'Delete'));
      await page.keyboard.press('Escape');
      await expect(entryMenu(page)).toBeHidden();
      await expect(entryMenuButton(entry)).toBeFocused();

      await page.keyboard.press('Enter');
      await arrowDownTo(page, entryMenuItem(page, 'Edit'));
      await page.keyboard.press('Enter');
      await expect(editDialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(entryMenuButton(entry)).toBeFocused();

      await page.keyboard.press('Enter');
      await arrowDownTo(page, entryMenuItem(page, SAVE_AS_FREQUENT_ENTRY));
      await page.keyboard.press('Enter');
      await expect(saveAsDialog(page)).toBeVisible();
    });

    test('is not offered while an Entry is selected, and is offered again after leaving selection', async ({ page }) => {
      const { first, second } = entries3(randomUUID());
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
      await expect(entryMenuButton(surface.entry(page, second))).toBeVisible();

      await entryMemo(surface.entry(page, first), first).click();
      await expect(sheet(page)).toBeVisible();

      await expect(entryMenuButton(surface.shown(page))).toHaveCount(0);

      await clearButton(page).click();
      await expect(entryMenuButton(surface.entry(page, second))).toBeVisible();
    });
  });
}
