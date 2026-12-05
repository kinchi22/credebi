import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { bulkMemo } from './bulk-entries';
import { DAY, deleteButton, listedEntry, openDelete, openEditEntry, postEntries, saveEdit, twoLine } from './entries';
import { chevron, expectExpanded } from './entry-density';
import { FAR_DOWN_MULTI_LINE } from './long-log';
import {
  statusRegion,
  BULK_SIZE,
  expectShown,
  showMoreControl,
  shownEntries,
  failLoads,
  holdLoads,
  LOG_LIMIT,
  LOG_PAGE,
  loadNext,
  loadUpTo,
  memosFrom,
  openLogWith,
  postFromForm,
  searchLink,
} from './entry-log-pages';
import { PHONE, viewportOf } from './viewport';
import { ENTRY_SEARCH_PATH, ENTRY_SEARCH_WITHOUT_QUERY } from './routes';

const NEWEST = BULK_SIZE - 1;

test('shows only the most recent 50 Entries by Entered at in the Entry log at first', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);

  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_PAGE + 1));
  await expect(showMoreControl(page)).toHaveAccessibleName(/show more/i);
  await expect(listedEntry(page, bulkMemo(NEWEST - LOG_PAGE))).toHaveCount(0);
});

test('shows only the first 50 Entries again after a reload, however many were loaded', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  await loadUpTo(page, 150);

  await page.reload();

  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_PAGE + 1));
});

test('loads the next 50 Entries in the same order when the end of the shown Entries scrolls into view, without reloading the page', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  await page.evaluate('window.stayedOnThePage = true');

  await loadNext(page, LOG_PAGE, 2 * LOG_PAGE);

  await expectShown(page, memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1));
  expect(await page.evaluate('window.stayedOnThePage'), 'the page was not reloaded').toBe(true);
  expect(new URL(page.url()).search, 'the loaded Entries are not kept in the address').toBe('');
});

test('loads the next 50 Entries when the Show more control is activated from the keyboard without scrolling to it', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  await expect(showMoreControl(page)).toHaveAccessibleName(/show more/i);

  await showMoreControl(page).evaluate((element: { focus: (options: { preventScroll: boolean }) => void }) => {
    element.focus({ preventScroll: true });
  });
  await expect(showMoreControl(page)).toBeFocused();
  expect(await page.evaluate('window.scrollY'), 'the control was not scrolled into view').toBe(0);
  await page.keyboard.press('Enter');

  await expectShown(page, memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1));
});

test('repeats and skips no Entry when one is posted, edited and deleted between loads, and shows each change wherever it is', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const posted = `Posted between loads ${run}`;
  const correctedFirst = `Corrected on the first page ${run}`;
  const correctedLater = `Corrected on a later page ${run}`;
  await openLogWith(page, BULK_SIZE);
  await loadNext(page, LOG_PAGE, 2 * LOG_PAGE);
  const editedFirst = NEWEST - 20;
  const editedLater = NEWEST - 80;
  const deleted = NEWEST - 70;
  const loaded = memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1);

  await postFromForm(page, posted);

  await expectShown(page, [posted, ...loaded]);

  for (const [memo, corrected] of [
    [bulkMemo(editedFirst), correctedFirst],
    [bulkMemo(editedLater), correctedLater],
  ] as const) {
    const dialog = await openEditEntry(listedEntry(page, memo));
    await dialog.getByLabel('Memo').fill(corrected);
    await saveEdit(dialog);
  }

  const afterEdits = [posted, ...loaded].map((memo) =>
    memo === bulkMemo(editedFirst) ? correctedFirst : memo === bulkMemo(editedLater) ? correctedLater : memo,
  );
  await expectShown(page, afterEdits);

  const confirm = await openDelete(listedEntry(page, bulkMemo(deleted)));
  await deleteButton(confirm).click();
  await expect(confirm).toBeHidden();

  const afterChanges = afterEdits.filter((memo) => memo !== bulkMemo(deleted));
  await expectShown(page, afterChanges);

  await loadNext(page, afterChanges.length, afterChanges.length + LOG_PAGE);

  await expectShown(page, [...afterChanges, ...memosFrom(NEWEST - 2 * LOG_PAGE, NEWEST - 3 * LOG_PAGE + 1)]);
});

test('stops loading at 500 Entries and shows a message that links to Entry search with no Search criteria', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);

  await loadUpTo(page, LOG_LIMIT - LOG_PAGE);
  const beforeLimit = await statusRegion(page).textContent();

  await loadNext(page, LOG_LIMIT - LOG_PAGE, LOG_LIMIT);

  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_LIMIT + 1));
  await expect(showMoreControl(page)).toHaveCount(0);
  await expect(statusRegion(page)).not.toHaveText(beforeLimit ?? '');
  await expect(searchLink(page)).toHaveAttribute('href', ENTRY_SEARCH_PATH);
  await searchLink(page).click();
  await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
});

test('puts a posted Entry on top while the oldest shown Entry leaves the end when 500 Entries are shown', async ({ page }) => {
  test.slow();
  const posted = `Posted at the limit ${randomUUID()}`;
  await openLogWith(page, BULK_SIZE);
  await loadUpTo(page, LOG_LIMIT);

  await postFromForm(page, posted);

  await expectShown(page, [posted, ...memosFrom(NEWEST, NEWEST - LOG_LIMIT + 2)]);
  await expect(listedEntry(page, bulkMemo(NEWEST - LOG_LIMIT + 1))).toHaveCount(0);
  await expect(showMoreControl(page)).toHaveCount(0);
  await expect(searchLink(page)).toBeVisible();
});

test('ends the list with no control and no message about Entry search when fewer Entries exist than one Log page', async ({ page }) => {
  await openLogWith(page, 30);

  await expectShown(page, memosFrom(29, 0));
  await expect(showMoreControl(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

test('ends the list with no control and no message about Entry search when the last Log page has fewer Entries than asked for', async ({ page }) => {
  test.slow();
  await openLogWith(page, 120);
  await loadUpTo(page, 120);

  await expectShown(page, memosFrom(119, 0));
  await expect(showMoreControl(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

test('ends the list with no message about Entry search when exactly 500 Entries exist', async ({ page }) => {
  test.slow();
  await openLogWith(page, LOG_LIMIT);
  await loadUpTo(page, LOG_LIMIT);

  await expectShown(page, memosFrom(LOG_LIMIT - 1, 0));
  await expect(showMoreControl(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

const ABOVE_HELD_OPEN = 60;

test('keeps a held-open Multi-line Entry from a later Log page open when more Entries load and when the Entry log rereads after a post', async ({ page }) => {
  test.slow();
  const posted = `Posted after expanding ${randomUUID()}`;
  await openLogWith(page, BULK_SIZE);
  await postEntries(page, [FAR_DOWN_MULTI_LINE]);
  await postEntries(
    page,
    Array.from({ length: ABOVE_HELD_OPEN }, (_, index) => twoLine({ day: DAY, memo: `Above ${String(index)}` })),
  );
  await page.goto('/entries');
  await loadNext(page, LOG_PAGE, 2 * LOG_PAGE);
  const entry = listedEntry(page, FAR_DOWN_MULTI_LINE.memo);
  await expect(entry).toHaveCount(1);
  const desktop = viewportOf(page);
  await page.setViewportSize(PHONE);
  await entry.scrollIntoViewIfNeeded();
  await chevron(entry, FAR_DOWN_MULTI_LINE).click();
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);

  await loadNext(page, 2 * LOG_PAGE, 3 * LOG_PAGE);
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);

  await page.setViewportSize(desktop);
  await postFromForm(page, posted);
  await page.setViewportSize(PHONE);
  await expect(shownEntries(page)).toHaveCount(3 * LOG_PAGE + 1);
  await expectExpanded(entry, FAR_DOWN_MULTI_LINE, true);
});

test('says that more Entries are loading, disables the control meanwhile, and announces when they have loaded', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  const held = await holdLoads(page);

  await showMoreControl(page).scrollIntoViewIfNeeded();

  await expect(showMoreControl(page)).toBeDisabled();
  await expect(showMoreControl(page)).toHaveAccessibleName(/loading/i);
  await expect(statusRegion(page)).toContainText(/loading/i);
  await expect(shownEntries(page)).toHaveCount(LOG_PAGE);

  held.release();

  await expect(shownEntries(page)).toHaveCount(2 * LOG_PAGE);
  await expect(statusRegion(page)).toContainText(/loaded/i);
  await expect(showMoreControl(page)).toHaveAccessibleName(/show more/i);
  await expect(showMoreControl(page)).toBeEnabled();
});

test('says that loading failed, announces it, keeps the shown Entries, and retries from the same control', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  const failing = await failLoads(page);

  await showMoreControl(page).scrollIntoViewIfNeeded();

  await expect(showMoreControl(page)).toHaveAccessibleName(/try again/i);
  await expect(showMoreControl(page)).toBeEnabled();
  await expect(statusRegion(page)).toContainText(/failed|could not/i);
  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_PAGE + 1));

  failing.release();
  await showMoreControl(page).click();

  await expectShown(page, memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1));
  await expect(statusRegion(page)).not.toContainText(/failed|could not/i);
});
