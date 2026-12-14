import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { bulkDay, bulkMemo, memosFrom } from './bulk-entries';
import { fixToday } from './date-presets';
import { shownDay } from './day-input';
import {
  deleteButton,
  listedEntry,
  openDelete,
  openEditEntry,
  postEntries,
  saveEdit,
  twoLine,
} from './entries';
import { chevron, expectExpanded } from './entry-density';
import { EARLIEST, resultFor, results, search, toField } from './entry-search';
import {
  SEARCH_BULK_SIZE,
  expectShownResults,
  failSearchLoads,
  holdSearchLoads,
  loadNextResults,
  loadResultsUpTo,
  narrowingMessage,
  openSearchWith,
  resultsStatus,
  SEARCH_EVERYTHING,
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_LIMIT,
  seedSearch,
  shownResults,
  showMoreResults,
} from './entry-search-pages';
import { FAR_DOWN_MULTI_LINE } from './long-log';
import { accountLink } from './report-tables';
import {
  ASSETS_AND_LIABILITIES_PATH,
  ENTRY_SEARCH_PATH,
  ENTRY_SEARCH_WITHOUT_QUERY,
  queryOf,
} from './routes';
import { BOOKS_OPEN, freshIdentifier, signIn } from './session';
import { PHONE, viewportOf } from './viewport';

const NEWEST = SEARCH_BULK_SIZE - 1;

const PER_DAY = 30;

test('shows only the first 50 matching Entries at first, latest calendar day first and latest entered first within a day', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - SEARCH_PAGE_SIZE + 1));
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);
  await expect(resultFor(page, bulkMemo(NEWEST - SEARCH_PAGE_SIZE))).toHaveCount(0);
});

test('shows only the first 50 Entries again after a reload, however many were loaded', async ({ page }) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  await loadResultsUpTo(page, 150);

  await page.reload();

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - SEARCH_PAGE_SIZE + 1));
});

test('loads the next 50 Entries in the same order when the end of the shown Entries scrolls into view, without reloading the page', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  const query = new URL(page.url()).search;
  await page.evaluate('window.stayedOnThePage = true');

  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - 2 * SEARCH_PAGE_SIZE + 1));
  expect(await page.evaluate('window.stayedOnThePage'), 'the page was not reloaded').toBe(true);
  expect(new URL(page.url()).search, 'the loaded Entries are not kept in the address').toBe(query);
});

test('loads the next 50 Entries when the Show more control is activated from the keyboard without scrolling to it', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);

  await showMoreResults(page).evaluate(
    (element: { focus: (options: { preventScroll: boolean }) => void }) => {
      element.focus({ preventScroll: true });
    },
  );
  await expect(showMoreResults(page)).toBeFocused();
  expect(await page.evaluate('window.scrollY'), 'the control was not scrolled into view').toBe(0);
  await page.keyboard.press('Enter');

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - 2 * SEARCH_PAGE_SIZE + 1));
});

test('continues across a page boundary inside one calendar day, repeating and skipping no Entry', async ({
  page,
}) => {
  test.slow();
  const total = 130;
  await openSearchWith(page, total);

  await expectShownResults(page, memosFrom(total - 1, total - SEARCH_PAGE_SIZE));
  await loadResultsUpTo(page, total);

  await expectShownResults(page, memosFrom(total - 1, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
});

test('continues across page boundaries that fall inside calendar days, repeating and skipping no Entry', async ({
  page,
}) => {
  test.slow();
  const total = 210;
  const perDay = 35;
  await openSearchWith(page, total, perDay);

  await loadResultsUpTo(page, total);

  await expectShownResults(page, memosFrom(total - 1, 0));
  await expect(resultFor(page, bulkMemo(total - 1))).toContainText(bulkDay(total - 1, perDay));
  await expect(resultFor(page, bulkMemo(0))).toContainText(bulkDay(0, perDay));
});

test('repeats and skips no Entry when Entries of one calendar day are edited between loads', async ({ page }) => {
  test.slow();
  const total = 130;
  const newest = total - 1;
  const onFirstPage = 85;
  const onSecondPage = 60;
  await openSearchWith(page, total);
  const firstDialog = await openEditEntry(listedEntry(page, bulkMemo(onFirstPage)));
  await firstDialog.getByLabel('Memo').fill(`${bulkMemo(onFirstPage)} edited`);
  await saveEdit(firstDialog);
  await expect(listedEntry(page, `${bulkMemo(onFirstPage)} edited`)).toHaveCount(1);
  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  const secondDialog = await openEditEntry(listedEntry(page, bulkMemo(onSecondPage)));
  await secondDialog.getByLabel('Memo').fill(`${bulkMemo(onSecondPage)} edited`);
  await saveEdit(secondDialog);
  await expect(listedEntry(page, `${bulkMemo(onSecondPage)} edited`)).toHaveCount(1);

  await loadResultsUpTo(page, total);

  const expected = memosFrom(newest, 0).map((memo) =>
    memo === bulkMemo(onFirstPage) || memo === bulkMemo(onSecondPage) ? `${memo} edited` : memo,
  );
  await expectShownResults(page, expected);
  await expect(showMoreResults(page)).toHaveCount(0);
});

test('repeats and skips no Entry when one is deleted between loads, and keeps the rest', async ({ page }) => {
  test.slow();
  const total = 210;
  const newest = total - 1;
  const deleted = newest - 70;
  await openSearchWith(page, total, PER_DAY);
  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  const loaded = memosFrom(newest, newest - 2 * SEARCH_PAGE_SIZE + 1);

  const confirm = await openDelete(listedEntry(page, bulkMemo(deleted)));
  await deleteButton(confirm).click();
  await expect(confirm).toBeHidden();

  const afterDelete = loaded.filter((memo) => memo !== bulkMemo(deleted));
  await expectShownResults(page, afterDelete);

  await loadNextResults(page, afterDelete.length, afterDelete.length + SEARCH_PAGE_SIZE);

  await expectShownResults(page, [
    ...afterDelete,
    ...memosFrom(newest - 2 * SEARCH_PAGE_SIZE, newest - 3 * SEARCH_PAGE_SIZE + 1),
  ]);
});

test('moves an Entry from a later Search page to where its calendar day and Entered at put it, and removes it when it no longer matches the Search criteria', async ({
  page,
}) => {
  test.slow();
  const total = 130;
  const perDay = 65;
  const newest = total - 1;
  const lastDay = bulkDay(newest, perDay);
  await openSearchWith(page, total, perDay, `${ENTRY_SEARCH_PATH}?from=${EARLIEST}&to=${lastDay}`);
  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  const moved = newest - 80;
  const removed = newest - 60;

  const movedDialog = await openEditEntry(listedEntry(page, bulkMemo(moved)));
  await movedDialog.getByLabel('Date').fill(lastDay);
  await saveEdit(movedDialog);

  await expect(shownResults(page)).toHaveCount(2 * SEARCH_PAGE_SIZE);
  await expect(shownResults(page).first()).toContainText(bulkMemo(newest));
  await expect(shownResults(page).nth(perDay)).toContainText(bulkMemo(moved));
  await expect(shownResults(page).nth(perDay)).toContainText(lastDay);

  const removedDialog = await openEditEntry(listedEntry(page, bulkMemo(removed)));
  await removedDialog.getByLabel('Date').fill('2099-12-31');
  await saveEdit(removedDialog);

  await expect(shownResults(page)).toHaveCount(2 * SEARCH_PAGE_SIZE - 1);
  await expect(resultFor(page, bulkMemo(removed))).toHaveCount(0);
  await expect(resultFor(page, bulkMemo(moved))).toHaveCount(1);

  await loadNextResults(page, 2 * SEARCH_PAGE_SIZE - 1, total - 1);

  const onLastDay = memosFrom(newest, perDay).filter((memo) => memo !== bulkMemo(removed));
  const onFirstDay = memosFrom(perDay - 1, 0).filter((memo) => memo !== bulkMemo(moved));
  await expectShownResults(page, [...onLastDay, bulkMemo(moved), ...onFirstDay]);
  await expect(showMoreResults(page)).toHaveCount(0);
});

test('lists an Entry entered earlier on a later calendar day above one entered later on an earlier day', async ({
  page,
}) => {
  const earlierDay = `${EARLIEST.slice(0, 4)}-06-15`;
  const posted = `Entered last on an earlier day ${randomUUID()}`;
  await openSearchWith(page, 30);
  await postEntries(page, [twoLine({ day: earlierDay, memo: posted })]);

  await page.reload();

  await expectShownResults(page, [...memosFrom(29, 0), posted]);
});

test('starts again from the first Search page when the Search criteria change', async ({ page }) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  await loadResultsUpTo(page, 150);
  const narrowedTo = bulkDay(299, PER_DAY);

  await search(page, { to: narrowedTo });

  await expectShownResults(page, memosFrom(299, 299 - SEARCH_PAGE_SIZE + 1));
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);
  await expect(toField(page)).toHaveValue(shownDay(narrowedTo));
});

test('pages the cold visit with no query', async ({ page }) => {
  test.slow();
  const total = 60;
  await seedSearch(page, total);
  await fixToday(page, '2026-01-15');

  await page.goto(ENTRY_SEARCH_PATH);

  await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
  await expectShownResults(page, memosFrom(total - 1, total - SEARCH_PAGE_SIZE));
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);

  await loadNextResults(page, SEARCH_PAGE_SIZE, total);

  await expectShownResults(page, memosFrom(total - 1, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
});

test("pages an Account's Entry search opened from its name in Assets and liabilities", async ({ page }) => {
  test.slow();
  const total = 120;
  await seedSearch(page, total);

  await page.goto(`${ASSETS_AND_LIABILITIES_PATH}?date=2026-12-31`);
  await accountLink(page, 'Assets', 'Cash').click();

  await expect(page).toHaveURL((url) => url.pathname === ENTRY_SEARCH_PATH);
  expect(queryOf(page).get('to')).toBe('2026-12-31');
  await expectShownResults(page, memosFrom(total - 1, total - SEARCH_PAGE_SIZE));
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);

  await loadResultsUpTo(page, total);

  await expectShownResults(page, memosFrom(total - 1, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
});

test('stops loading at 1,000 Entries and shows a message naming the first and last calendar day shown, telling the User to search with To on or before the last day, and announces it', async ({
  page,
}) => {
  test.slow();
  const perDay = 10;
  await openSearchWith(page, SEARCH_BULK_SIZE, perDay);

  await loadResultsUpTo(page, SEARCH_RESULT_LIMIT - SEARCH_PAGE_SIZE);
  const beforeLimit = await resultsStatus(page).textContent();

  await loadNextResults(page, SEARCH_RESULT_LIMIT - SEARCH_PAGE_SIZE, SEARCH_RESULT_LIMIT);

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - SEARCH_RESULT_LIMIT + 1));
  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(resultsStatus(page)).not.toHaveText(beforeLimit ?? '');
  const firstDay = bulkDay(NEWEST, perDay);
  const lastDay = bulkDay(NEWEST - SEARCH_RESULT_LIMIT + 1, perDay);
  await expect(narrowingMessage(page)).toBeVisible();
  await expect(narrowingMessage(page)).toContainText(firstDay);
  await expect(narrowingMessage(page)).toContainText(lastDay);
  await expect(narrowingMessage(page).locator('a')).toHaveCount(0);
  await expect(results(page).getByRole('link', { name: /search|narrow|older/i })).toHaveCount(0);
  await expect(resultsStatus(page)).toContainText(lastDay);
});

test('ends the list with no message about narrowing when exactly 1,000 Entries match', async ({ page }) => {
  test.slow();
  const perDay = 10;
  await openSearchWith(page, SEARCH_RESULT_LIMIT, perDay);
  await loadResultsUpTo(page, SEARCH_RESULT_LIMIT);

  await expectShownResults(page, memosFrom(SEARCH_RESULT_LIMIT - 1, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(narrowingMessage(page)).toHaveCount(0);
});

test('ends the list with no control and no message when fewer Entries match than one Search page', async ({
  page,
}) => {
  await openSearchWith(page, 30);

  await expectShownResults(page, memosFrom(29, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(narrowingMessage(page)).toHaveCount(0);
});

test('ends the list with no control and no message when the last Search page has fewer Entries than asked for', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, 120);
  await loadResultsUpTo(page, 120);

  await expectShownResults(page, memosFrom(119, 0));
  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(narrowingMessage(page)).toHaveCount(0);
});

test('keeps a held-open Multi-line Entry from a later Search page open when more Entries load and when the list rereads after an edit', async ({
  page,
}) => {
  test.slow();
  const edited = `Edited after expanding ${randomUUID()}`;
  const perDay = 120;
  await openSearchWith(page, 200, perDay);
  const posted = { ...FAR_DOWN_MULTI_LINE, day: bulkDay(0, perDay) };
  await postEntries(page, [posted]);
  await page.goto(SEARCH_EVERYTHING);
  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  const entry = listedEntry(page, FAR_DOWN_MULTI_LINE.memo);
  await expect(entry).toHaveCount(1);
  const desktop = viewportOf(page);
  await page.setViewportSize(PHONE);
  await entry.scrollIntoViewIfNeeded();
  await chevron(entry, posted).click();
  await expectExpanded(entry, posted, true);

  await loadNextResults(page, 2 * SEARCH_PAGE_SIZE, 3 * SEARCH_PAGE_SIZE);
  await expectExpanded(entry, posted, true);

  await page.setViewportSize(desktop);
  const dialog = await openEditEntry(listedEntry(page, bulkMemo(199)));
  await dialog.getByLabel('Memo').fill(edited);
  await saveEdit(dialog);
  await page.setViewportSize(PHONE);
  await expect(listedEntry(page, edited)).toHaveCount(1);
  await expect(shownResults(page)).toHaveCount(3 * SEARCH_PAGE_SIZE);
  await expectExpanded(entry, posted, true);
});

test('says that more Entries are loading, disables the control meanwhile, and announces when they have loaded', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  const held = await holdSearchLoads(page);

  await showMoreResults(page).scrollIntoViewIfNeeded();

  await expect(showMoreResults(page)).toBeDisabled();
  await expect(showMoreResults(page)).toHaveAccessibleName(/loading/i);
  await expect(resultsStatus(page)).toContainText(/loading/i);
  await expect(shownResults(page)).toHaveCount(SEARCH_PAGE_SIZE);

  held.release();

  await expect(shownResults(page)).toHaveCount(2 * SEARCH_PAGE_SIZE);
  await expect(resultsStatus(page)).toContainText(/loaded/i);
  await expect(showMoreResults(page)).toHaveAccessibleName(/show more/i);
  await expect(showMoreResults(page)).toBeEnabled();
});

test('says that loading failed, announces it, keeps the shown Entries, and retries from the same control', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, SEARCH_BULK_SIZE, PER_DAY);
  const failing = await failSearchLoads(page);

  await showMoreResults(page).scrollIntoViewIfNeeded();

  await expect(showMoreResults(page)).toHaveAccessibleName(/try again/i);
  await expect(showMoreResults(page)).toBeEnabled();
  await expect(resultsStatus(page)).toContainText(/failed|could not/i);
  await expectShownResults(page, memosFrom(NEWEST, NEWEST - SEARCH_PAGE_SIZE + 1));

  failing.release();
  await showMoreResults(page).click();

  await expectShownResults(page, memosFrom(NEWEST, NEWEST - 2 * SEARCH_PAGE_SIZE + 1));
  await expect(resultsStatus(page)).not.toContainText(/failed|could not/i);
});

test("never shows one User's Entries in another User's paged results", async ({ browser }) => {
  test.slow();
  const others = `Other User ${randomUUID()}`;
  const first = await browser.newContext();
  const second = await browser.newContext();
  try {
    const owner = await first.newPage();
    await seedSearch(owner, 120);
    await owner.goto(SEARCH_EVERYTHING);
    await loadResultsUpTo(owner, 120);
    await expectShownResults(owner, memosFrom(119, 0));

    const other = await second.newPage();
    await signIn(other, {
      identifier: freshIdentifier(),
      accountsStartOn: BOOKS_OPEN,
    });
    await postEntries(other, [twoLine({ day: '2026-09-15', memo: others })]);
    await other.goto(SEARCH_EVERYTHING);

    await expectShownResults(other, [others]);
    await expect(showMoreResults(other)).toHaveCount(0);
  } finally {
    await first.close();
    await second.close();
  }
});
