import { expect, test, type Page } from '@playwright/test';
import { bulkDay, memosFrom } from './bulk-entries';
import { dateField, openEditEntry, saveEdit } from './entries';
import { actionsOf, bulkRow } from './entry-focus';
import { openSearchWith } from './entry-search-pages';
import { ENTRY_SEARCH } from './entry-surfaces';
import { ENTRY_SEARCH_PATH, rangePath } from './routes';

const DAY_BEFORE = '2025-12-31';

const ENOUGH_TO_SCROLL = 20;

const openSearchOfTheDay = (page: Page, count: number): Promise<void> =>
  openSearchWith(page, count, undefined, rangePath(ENTRY_SEARCH_PATH, bulkDay(0), bulkDay(0)));

async function moveToTheDayBefore(page: Page, index: number): Promise<void> {
  const dialog = await openEditEntry(bulkRow(page, ENTRY_SEARCH, index));
  await dateField(dialog).fill(DAY_BEFORE);
  await saveEdit(dialog);
}

test('focuses Entry actions on the row below after an edited Entry no longer matches the search', async ({ page }) => {
  await openSearchOfTheDay(page, 3);
  await ENTRY_SEARCH.expectShown(page, memosFrom(2, 0));

  await moveToTheDayBefore(page, 1);

  await ENTRY_SEARCH.expectShown(page, [...memosFrom(2, 2), ...memosFrom(0, 0)]);
  await expect(actionsOf(page, ENTRY_SEARCH, 0)).toBeFocused();
});

test('focuses Entry actions on the row above after the last result is edited and no longer matches the search', async ({ page }) => {
  await openSearchOfTheDay(page, 3);
  await ENTRY_SEARCH.expectShown(page, memosFrom(2, 0));

  await moveToTheDayBefore(page, 0);

  await ENTRY_SEARCH.expectShown(page, memosFrom(2, 1));
  await expect(actionsOf(page, ENTRY_SEARCH, 1)).toBeFocused();
});

test('focuses Entry actions on the row below after a new day moves the edited Entry below the last result loaded', async ({ page }) => {
  await ENTRY_SEARCH.openBulk(page, ENOUGH_TO_SCROLL);
  await ENTRY_SEARCH.expectShown(page, memosFrom(ENOUGH_TO_SCROLL - 1, 0));
  await expect(actionsOf(page, ENTRY_SEARCH, 0)).not.toBeInViewport();

  await moveToTheDayBefore(page, ENOUGH_TO_SCROLL - 1);

  await ENTRY_SEARCH.expectShown(page, memosFrom(ENOUGH_TO_SCROLL - 2, 0));
  await expect(actionsOf(page, ENTRY_SEARCH, ENOUGH_TO_SCROLL - 2)).toBeFocused();
});

test('focuses the page heading after the only result is edited and no longer matches the search', async ({ page }) => {
  await openSearchOfTheDay(page, 1);
  await ENTRY_SEARCH.expectShown(page, memosFrom(0, 0));

  await moveToTheDayBefore(page, 0);

  await expect(ENTRY_SEARCH.empty(page)).toBeVisible();
  await expect(ENTRY_SEARCH.heading(page)).toBeFocused();
});
