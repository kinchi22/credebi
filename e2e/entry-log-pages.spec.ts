import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { bulkMemo } from './bulk-entries';
import { deleteButton, listedEntry, openDelete, openEditEntry, postEntries, saveEdit } from './entries';
import { chevron, expectExpanded, line, type Titled } from './entry-density';
import {
  announcements,
  BULK_SIZE,
  control,
  expectShown,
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
  shown,
} from './entry-log-pages';
import { ENTRY_SEARCH_PATH, ENTRY_SEARCH_WITHOUT_QUERY } from './routes';

const NEWEST = BULK_SIZE - 1;

test('shows only the most recent 50 Entries by Entered at in the Entry log at first', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);

  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_PAGE + 1));
  await expect(control(page)).toHaveAccessibleName(/show more/i);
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

test('loads the next 50 Entries when the control is activated from the keyboard', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  const failing = await failLoads(page);
  await control(page).scrollIntoViewIfNeeded();
  await expect(control(page)).toHaveAccessibleName(/try again/i);
  await expect(shown(page)).toHaveCount(LOG_PAGE);
  failing.lift();

  await control(page).focus();
  await page.keyboard.press('Enter');

  await expectShown(page, memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1));
});

test('repeats and skips no Entry when one is posted, edited and deleted between loads, and shows each change wherever it is', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const posted = `Posted between loads ${run}`;
  const corrected = `Corrected between loads ${run}`;
  await openLogWith(page, BULK_SIZE);
  await loadNext(page, LOG_PAGE, 2 * LOG_PAGE);
  const edited = NEWEST - 20;
  const deleted = NEWEST - 70;

  await postFromForm(page, posted);

  await expectShown(page, [posted, ...memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1)]);

  const dialog = await openEditEntry(listedEntry(page, bulkMemo(edited)));
  await dialog.getByLabel('Memo').fill(corrected);
  await saveEdit(dialog);

  await expectShown(page, [
    posted,
    ...memosFrom(NEWEST, edited + 1),
    corrected,
    ...memosFrom(edited - 1, NEWEST - 2 * LOG_PAGE + 1),
  ]);

  const confirm = await openDelete(listedEntry(page, bulkMemo(deleted)));
  await deleteButton(confirm).click();
  await expect(confirm).toBeHidden();

  const afterChanges = [
    posted,
    ...memosFrom(NEWEST, edited + 1),
    corrected,
    ...memosFrom(edited - 1, deleted + 1),
    ...memosFrom(deleted - 1, NEWEST - 2 * LOG_PAGE + 1),
  ];
  await expectShown(page, afterChanges);

  await loadNext(page, afterChanges.length, afterChanges.length + LOG_PAGE);

  await expectShown(page, [...afterChanges, ...memosFrom(NEWEST - 2 * LOG_PAGE, NEWEST - 3 * LOG_PAGE + 1)]);
});

test('stops loading at 500 Entries and shows a message that links to Entry search with no Search criteria', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);

  await loadUpTo(page, LOG_LIMIT);

  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_LIMIT + 1));
  await expect(control(page)).toHaveCount(0);
  await expect(announcements(page)).toContainText(String(LOG_LIMIT));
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
  await expect(control(page)).toHaveCount(0);
  await expect(searchLink(page)).toBeVisible();
});

test('ends the list with no control and no message about Entry search when fewer Entries exist than one Log page', async ({ page }) => {
  await openLogWith(page, 30);

  await expectShown(page, memosFrom(29, 0));
  await expect(control(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

test('ends the list with no control and no message about Entry search when the last Log page has fewer Entries than asked for', async ({ page }) => {
  test.slow();
  await openLogWith(page, 120);
  await loadUpTo(page, 120);

  await expectShown(page, memosFrom(119, 0));
  await expect(control(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

test('ends the list with no message about Entry search when exactly 500 Entries exist', async ({ page }) => {
  test.slow();
  await openLogWith(page, LOG_LIMIT);
  await loadUpTo(page, LOG_LIMIT);

  await expectShown(page, memosFrom(LOG_LIMIT - 1, 0));
  await expect(control(page)).toHaveCount(0);
  await expect(searchLink(page)).toHaveCount(0);
});

const MULTI_LINE: Titled = {
  day: '2026-09-15',
  title: 'Held open',
  memo: 'Held open across loads.',
  lines: [
    line('Debit', 'Cash', '10000'),
    line('Debit', 'Food', '2500'),
    line('Credit', 'Salary', '12000'),
    line('Credit', 'Opening balance equity', '500'),
  ],
};

test('keeps a held-open Multi-line Entry open when the next Log page loads and when the Entry log rereads after a post', async ({ page }) => {
  test.slow();
  const posted = `Posted after expanding ${randomUUID()}`;
  await openLogWith(page, BULK_SIZE);
  await postEntries(page, [MULTI_LINE]);
  await page.goto('/entries');
  const entry = listedEntry(page, MULTI_LINE.memo);
  await chevron(entry, MULTI_LINE).click();
  await expectExpanded(entry, MULTI_LINE, true);

  await loadNext(page, LOG_PAGE, 2 * LOG_PAGE);
  await expectExpanded(entry, MULTI_LINE, true);

  await postFromForm(page, posted);
  await expect(shown(page)).toHaveCount(2 * LOG_PAGE + 1);
  await expectExpanded(entry, MULTI_LINE, true);
});

test('says that more Entries are loading, disables the control meanwhile, and announces when they have loaded', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  const held = await holdLoads(page);

  await control(page).scrollIntoViewIfNeeded();

  await expect(control(page)).toBeDisabled();
  await expect(control(page)).toHaveAccessibleName(/loading/i);
  await expect(announcements(page)).toContainText(/loading/i);
  await expect(shown(page)).toHaveCount(LOG_PAGE);

  held.lift();

  await expect(shown(page)).toHaveCount(2 * LOG_PAGE);
  await expect(announcements(page)).toContainText(/loaded/i);
  await expect(control(page)).toHaveAccessibleName(/show more/i);
  await expect(control(page)).toBeEnabled();
});

test('says that loading failed, announces it, keeps the shown Entries, and retries from the same control', async ({ page }) => {
  test.slow();
  await openLogWith(page, BULK_SIZE);
  const failing = await failLoads(page);

  await control(page).scrollIntoViewIfNeeded();

  await expect(control(page)).toHaveAccessibleName(/try again/i);
  await expect(control(page)).toBeEnabled();
  await expect(announcements(page)).toContainText(/failed|could not/i);
  await expectShown(page, memosFrom(NEWEST, NEWEST - LOG_PAGE + 1));

  failing.lift();
  await control(page).click();

  await expectShown(page, memosFrom(NEWEST, NEWEST - 2 * LOG_PAGE + 1));
  await expect(announcements(page)).not.toContainText(/failed|could not/i);
});
