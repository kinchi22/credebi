import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { bulkDay, bulkMemo, memosFrom } from './bulk-entries';
import { deleteListed, type Heading, type TwoLineEntry, listedEntry, openEditEntry, postEntries, saveEdit, submit, twoLine } from './entries';
import { clickEmptySpace } from './entry-density';
import { search } from './entry-search';
import { fixToday } from './date-presets';
import {
  expectShownResults,
  loadNextResults,
  openSearchWith,
  SEARCH_EVERYTHING,
  shownResults,
  showMoreResults,
} from './entry-search-pages';
import { ENTRY_LOG, ENTRY_SEARCH } from './entry-surfaces';
import {
  expectCountAndEntriesNeverDisagreed,
  expectMatchCount,
  expectNoMatchCount,
  watchCountAgainstEntries,
} from './match-count';
import {
  abortServerActionsBeyondDeletion,
  ENTRY_SEARCH_PATH,
  holdServerActionsBeyondDeletion,
  recordServerActionIds,
} from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { confirmBulkDelete, headingOf, openWith, twoLineOf } from './select-entries';

const ferryOne = (run: string): string => `Ferry one ${run}`;

const ferryTwo = (run: string): string => `Ferry two ${run}`;

const ferryThree = (run: string): string => `Ferry three ${run}`;

const postedFerries = (run: string): readonly TwoLineEntry[] =>
  [ferryOne(run), ferryTwo(run), ferryThree(run)].map((memo) => twoLine({ day: '2026-06-15', memo }));

const five = (run: string): { readonly a: Heading; readonly b: Heading; readonly rest: readonly Heading[] } => ({
  a: headingOf(run, 'A'),
  b: headingOf(run, 'B'),
  rest: ['C', 'D', 'E'].map((label) => headingOf(run, label)),
});

const fivePosted = (run: string): readonly TwoLineEntry[] => {
  const { a, b, rest } = five(run);
  return [a, b, ...rest].map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000'));
};

async function selectNewestTwoOfBulk(page: Page): Promise<void> {
  const second = { day: bulkDay(58), memo: bulkMemo(58) };
  await clickEmptySpace(shownResults(page).first());
  await clickEmptySpace(ENTRY_SEARCH.entry(page, second));
}

test('lowers the Match count when one Entry is deleted', async ({ page }) => {
  const run = randomUUID();
  await openWith(page, ENTRY_SEARCH, fivePosted(run));
  await expectMatchCount(page, '5 entries');
  await watchCountAgainstEntries(page);

  await deleteListed(ENTRY_SEARCH.entry(page, five(run).a));

  await expectMatchCount(page, '4 entries');
  await expect(shownResults(page)).toHaveCount(4);
  await expectCountAndEntriesNeverDisagreed(page);
});

test('lowers the Match count by the number of Entries deleted at once', async ({ page }) => {
  const run = randomUUID();
  const { a, b } = five(run);
  await openWith(page, ENTRY_SEARCH, fivePosted(run));
  await expectMatchCount(page, '5 entries');
  await clickEmptySpace(ENTRY_SEARCH.entry(page, a));
  await clickEmptySpace(ENTRY_SEARCH.entry(page, b));
  await watchCountAgainstEntries(page);

  await confirmBulkDelete(page, 2);

  await expectMatchCount(page, '3 entries');
  await expect(shownResults(page)).toHaveCount(3);
  await expectCountAndEntriesNeverDisagreed(page);
});

test('lowers the Match count when an Entry is edited out of the search, and keeps it when an Entry that still matches is edited', async ({
  page,
}) => {
  const run = randomUUID();
  await openWith(page, ENTRY_SEARCH, postedFerries(run));
  await search(page, { memo: run });
  await expectMatchCount(page, '3 entries');
  await watchCountAgainstEntries(page);

  const leaving = await openEditEntry(listedEntry(page, ferryOne(run)));
  await leaving.getByLabel('Memo').fill('Moved away');
  await saveEdit(leaving);

  await expect(listedEntry(page, 'Moved away')).toHaveCount(0);
  await expect(shownResults(page)).toHaveCount(2);
  await expectMatchCount(page, '2 entries');
  await expectCountAndEntriesNeverDisagreed(page);

  const staying = await openEditEntry(listedEntry(page, ferryTwo(run)));
  await staying.getByLabel('Memo').fill(`Ferry two revised ${run}`);
  await saveEdit(staying);

  await expect(listedEntry(page, 'Ferry two revised')).toHaveCount(1);
  await expect(shownResults(page)).toHaveCount(2);
  await expectMatchCount(page, '2 entries');
});

test('keeps the earlier Match count with the earlier Entries while the reread after a delete is held, and changes both when it lands', async ({
  page,
}) => {
  test.slow();
  const called = recordServerActionIds(page);
  await openSearchWith(page, 60);
  await expectMatchCount(page, '60 entries');
  await selectNewestTwoOfBulk(page);
  const held = await holdServerActionsBeyondDeletion(page, ENTRY_SEARCH_PATH, called());

  await confirmBulkDelete(page, 2);
  await expect.poll(held.reached).toBe(true);

  await expectShownResults(page, memosFrom(59, 10));
  await expectMatchCount(page, '60 entries');

  held.release();

  await expectShownResults(page, memosFrom(57, 10));
  await expectMatchCount(page, '58 entries');
});

test('keeps the earlier Match count with the earlier Entries while the reread after an edit is held, and changes both when it lands', async ({
  page,
}) => {
  const run = randomUUID();
  const called = recordServerActionIds(page);
  await openWith(page, ENTRY_SEARCH, postedFerries(run));
  await search(page, { memo: run });
  await expectMatchCount(page, '3 entries');
  const held = await holdServerActionsBeyondDeletion(page, ENTRY_SEARCH_PATH, called());

  const dialog = await openEditEntry(listedEntry(page, ferryOne(run)));
  await dialog.getByLabel('Memo').fill('Moved away');
  await submit(dialog, 'Save');
  await expect.poll(held.reached).toBe(true);

  await expect(shownResults(page)).toHaveCount(3);
  await expectMatchCount(page, '3 entries');

  held.release();

  await expect(shownResults(page)).toHaveCount(2);
  await expectMatchCount(page, '2 entries');
});

test('keeps the earlier Match count with the earlier Entries and the failure message when the reread fails, and updates both on retry', async ({
  page,
}) => {
  test.slow();
  const called = recordServerActionIds(page);
  await openSearchWith(page, 60);
  await expectMatchCount(page, '60 entries');
  await selectNewestTwoOfBulk(page);
  const failing = await abortServerActionsBeyondDeletion(page, ENTRY_SEARCH_PATH, called());

  await confirmBulkDelete(page, 2);

  await expect(showMoreResults(page)).toHaveAccessibleName(/try again/i);
  await expect(page.getByRole('status').filter({ hasText: /could not be loaded/i })).toBeVisible();
  await expectShownResults(page, memosFrom(59, 10));
  await expectMatchCount(page, '60 entries');

  await expect.poll(failing.settled).toBe(true);
  failing.release();
  await showMoreResults(page).click();

  await expectShownResults(page, memosFrom(57, 0));
  await expectMatchCount(page, '58 entries');
  await expect(page.getByRole('status').filter({ hasText: /could not be loaded/i })).toHaveCount(0);
});

test('equals the number of Entries shown once the last match has loaded, when an Entry was deleted elsewhere meanwhile', async ({
  page,
}) => {
  test.slow();
  await openSearchWith(page, 120);
  await expectMatchCount(page, '120 entries');
  const elsewhere = await page.context().newPage();
  await elsewhere.goto(SEARCH_EVERYTHING);
  await search(elsewhere, { memo: bulkMemo(0) });
  await deleteListed(listedEntry(elsewhere, bulkMemo(0)));
  await elsewhere.close();

  await loadNextResults(page, 50, 100);
  await expectMatchCount(page, '120 entries');
  await loadNextResults(page, 100, 119);

  await expect(showMoreResults(page)).toHaveCount(0);
  await expectShownResults(page, memosFrom(119, 1));
  await expectMatchCount(page, '119 entries');
});

test('equals the number of Entries shown once the last match has loaded, when an Entry was posted elsewhere meanwhile', async ({
  page,
}) => {
  test.slow();
  const posted = `Posted elsewhere ${randomUUID()}`;
  await openSearchWith(page, 120);
  await expectMatchCount(page, '120 entries');
  await postEntries(page, [twoLine({ day: '2000-01-02', memo: posted })]);

  await loadNextResults(page, 50, 100);
  await expectMatchCount(page, '120 entries');
  await loadNextResults(page, 100, 121);

  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(listedEntry(page, posted)).toHaveCount(1);
  await expectMatchCount(page, '121 entries');
});

test('lowers the Match count on the visit with no query when an Entry is deleted or edited out of the default range', async ({
  page,
}) => {
  const run = randomUUID();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, postedFerries(run));
  await fixToday(page, '2026-06-20');
  await page.goto(ENTRY_SEARCH_PATH);
  await expectMatchCount(page, '3 entries');
  await watchCountAgainstEntries(page);

  await deleteListed(listedEntry(page, ferryOne(run)));

  await expectMatchCount(page, '2 entries');
  await expect(shownResults(page)).toHaveCount(2);

  const dialog = await openEditEntry(listedEntry(page, ferryTwo(run)));
  await dialog.getByLabel('Date').fill('2026-01-01');
  await saveEdit(dialog);

  await expect(shownResults(page)).toHaveCount(1);
  await expectMatchCount(page, '1 entry');
  await expectCountAndEntriesNeverDisagreed(page);
});

test('shows no Match count in the Entry log, before and after an Entry is deleted', async ({ page }) => {
  const run = randomUUID();
  await openWith(page, ENTRY_LOG, postedFerries(run));
  await expect(ENTRY_LOG.shown(page)).toHaveCount(3);
  await expectNoMatchCount(page);

  await deleteListed(listedEntry(page, ferryOne(run)));

  await expect(ENTRY_LOG.shown(page)).toHaveCount(2);
  await expectNoMatchCount(page);
});
