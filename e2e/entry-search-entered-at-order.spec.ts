import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { changeEntryDay, editMemo, escaped, listedEntry, openEditEntry, postEntries, saveEdit, twoLine } from './entries';
import { bulkDay, bulkMemo, memosFrom } from './bulk-entries';
import { EARLIEST, resultFor, results, search } from './entry-search';
import {
  expectShownResults,
  loadNextResults,
  openSearchWith,
  SEARCH_PAGE_SIZE,
  shownResults,
  showMoreResults,
} from './entry-search-pages';
import { ENTRY_SEARCH_PATH as SEARCH } from './routes';
import { BOOKS_OPEN, signIn } from './session';

const LATER_DAY = '2026-09-20';

const EARLIER_DAY = '2026-09-10';

const posted = (memo: string, day: string) => twoLine({ day, memo });

async function expectResultOrder(page: Page, memos: readonly string[]): Promise<void> {
  await expect(results(page).getByTestId('entry')).toHaveText(memos.map((memo) => new RegExp(escaped(memo))));
}

test('keeps an edited Entry below one entered later on the same calendar day in Entry search, after a reload too', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const earlier = `Earlier ${run}`;
  const later = `Later ${run}`;
  const edited = `Earlier edited ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [posted(earlier, LATER_DAY), posted(later, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });
  await expectResultOrder(page, [later, earlier]);

  await editMemo(page, earlier, edited);

  await expectResultOrder(page, [later, edited]);
  await page.reload();
  await expectResultOrder(page, [later, edited]);
});

test('keeps an Entry in place in Entry search when it is edited twice', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const first = `First ${run}`;
  const second = `Second ${run}`;
  const third = `Third ${run}`;
  const onceEdited = `Second once ${run}`;
  const twiceEdited = `Second twice ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [posted(first, LATER_DAY), posted(second, LATER_DAY), posted(third, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });

  await editMemo(page, second, onceEdited);
  await expectResultOrder(page, [third, onceEdited, first]);
  await editMemo(page, onceEdited, twiceEdited);

  await expectResultOrder(page, [third, twiceEdited, first]);
  await page.reload();
  await expectResultOrder(page, [third, twiceEdited, first]);
});

test('places an Entry whose calendar day changes among the new day\'s Entries by when it was entered in Entry search', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const moved = `Moved ${run}`;
  const sameDayFirst = `Same day first ${run}`;
  const sameDaySecond = `Same day second ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [posted(moved, EARLIER_DAY), posted(sameDayFirst, LATER_DAY), posted(sameDaySecond, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });

  await changeEntryDay(page, moved, LATER_DAY);

  await expectResultOrder(page, [sameDaySecond, sameDayFirst, moved]);
  await page.reload();
  await expectResultOrder(page, [sameDaySecond, sameDayFirst, moved]);
});

test('lists a newly posted Entry above an edited one on the same calendar day in Entry search', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const older = `Older ${run}`;
  const edited = `Older edited ${run}`;
  const newest = `Newest ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [posted(older, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });
  await editMemo(page, older, edited);

  await postEntries(page, [posted(newest, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });

  await expectResultOrder(page, [newest, edited]);
});

test('removes an edited Entry from Entry search when it stops matching and lists it in its place when it matches again', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const earlier = `Earlier ${run}`;
  const later = `Later ${run}`;
  const unmatched = `Unmatched ${randomUUID()}`;
  const matchingAgain = `Earlier again ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [posted(earlier, LATER_DAY), posted(later, LATER_DAY)]);
  await page.goto(SEARCH);
  await search(page, { memo: run });

  const dialog = await openEditEntry(listedEntry(page, earlier));
  await dialog.getByLabel('Memo').fill(unmatched);
  await saveEdit(dialog);
  await expectResultOrder(page, [later]);

  await page.goto('/entries');
  await editMemo(page, unmatched, matchingAgain);
  await page.goto(SEARCH);
  await search(page, { memo: run });

  await expectResultOrder(page, [later, matchingAgain]);
});

test('repeats and skips no Entry when Entries of one calendar day are edited between loads', async ({ page }) => {
  test.slow();
  const total = 130;
  const newest = total - 1;
  const onFirstPage = 85;
  const onSecondPage = 60;
  await openSearchWith(page, total);
  await editMemo(page, bulkMemo(onFirstPage), `${bulkMemo(onFirstPage)} edited`);
  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  await editMemo(page, bulkMemo(onSecondPage), `${bulkMemo(onSecondPage)} edited`);

  await loadNextResults(page, 2 * SEARCH_PAGE_SIZE, total);

  const expected = memosFrom(newest, 0).map((memo) =>
    memo === bulkMemo(onFirstPage) || memo === bulkMemo(onSecondPage) ? `${memo} edited` : memo,
  );
  await expectShownResults(page, expected);
  await expect(showMoreResults(page)).toHaveCount(0);
});

test('moves an Entry from a later Search page to where its calendar day and Entered at put it, and removes it when it no longer matches the Search criteria', async ({
  page,
}) => {
  test.slow();
  const total = 130;
  const perDay = 65;
  const newest = total - 1;
  const lastDay = bulkDay(newest, perDay);
  await openSearchWith(page, total, perDay, `${SEARCH}?from=${EARLIEST}&to=${lastDay}`);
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
