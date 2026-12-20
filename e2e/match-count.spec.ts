import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { bulkDay, bulkMemo, memosFrom } from './bulk-entries';
import { fixToday } from './date-presets';
import { postEntries, type MultiLineEntry, type TwoLineEntry } from './entries';
import { search } from './entry-search';
import {
  expectShownResults,
  loadNextResults,
  narrowingMessage,
  openSearchWith,
  SEARCH_BULK_SIZE,
  SEARCH_EVERYTHING,
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_LIMIT,
  seedSearch,
  shownResults,
  showMoreResults,
} from './entry-search-pages';
import { ENTRY_SEARCH } from './entry-surfaces';
import { expectBesideResultsHeading, expectMatchCount, expectPlainText } from './match-count';
import { accountLink } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH, ENTRY_SEARCH_PATH } from './routes';
import { BOOKS_OPEN, freshIdentifier, signIn } from './session';

const run = randomUUID();

const lunchOne: TwoLineEntry = {
  day: '2026-06-10',
  title: 'Lunch',
  memo: `alpha ${run}`,
  debitAccount: 'Food',
  creditAccount: 'Cash',
  amount: '1000',
};

const lunchTwo: TwoLineEntry = {
  day: '2026-06-20',
  title: 'Lunch',
  memo: `beta ${run}`,
  debitAccount: 'Food',
  creditAccount: 'Cash',
  amount: '2000',
};

const pay: TwoLineEntry = {
  day: '2026-06-25',
  title: 'Pay',
  memo: `alpha pay ${run}`,
  debitAccount: 'Cash',
  creditAccount: 'Salary',
  amount: '3000',
};

const dinner: TwoLineEntry = {
  day: '2026-07-05',
  title: 'Dinner',
  memo: `gamma ${run}`,
  debitAccount: 'Food',
  creditAccount: 'Credit card payable',
  amount: '4000',
};

const SEARCHED = [lunchOne, lunchTwo, pay, dinner];

const SPLIT: MultiLineEntry = {
  day: '2026-06-15',
  title: 'Split',
  memo: `split ${run}`,
  lines: [
    { side: 'Debit', account: 'Food', amount: '5000' },
    { side: 'Credit', account: 'Cash', amount: '3000' },
    { side: 'Credit', account: 'Cash', amount: '2000' },
  ],
};

test('shows the Match count on the heading row, 8px after the Results heading, outside it, as plain text, with the region still named Results', async ({
  page,
}) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, SEARCHED);
  await ENTRY_SEARCH.open(page);

  await expectMatchCount(page, '4 entries');
  await expectBesideResultsHeading(page);
  await expectPlainText(page);
});

test('shows 0 entries with the nothing-matched message when no Entry matches', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, SEARCHED);
  await page.goto(ENTRY_SEARCH_PATH);

  await search(page, { memo: `absent ${randomUUID()}` });

  await expectMatchCount(page, '0 entries');
  await expect(ENTRY_SEARCH.empty(page)).toBeVisible();
  await expect(shownResults(page)).toHaveCount(0);
});

test('shows 1 entry for one match and the number with entries for several', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, SEARCHED);
  await page.goto(ENTRY_SEARCH_PATH);

  await search(page, { memo: 'gamma' });
  await expectMatchCount(page, '1 entry');
  await expect(shownResults(page)).toHaveCount(1);

  await search(page, { memo: 'alpha' });
  await expectMatchCount(page, '2 entries');
  await expect(shownResults(page)).toHaveCount(2);

  await search(page, { memo: '' });
  await expectMatchCount(page, '4 entries');
});

test('counts a Multi-line Entry once, also when the Account searched by is named by more than one of its lines', async ({
  page,
}) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [SPLIT, pay, dinner]);
  await page.goto(ENTRY_SEARCH_PATH);

  await search(page, {});
  await expectMatchCount(page, '3 entries');
  await expect(shownResults(page)).toHaveCount(3);

  await search(page, { account: 'Cash' });
  await expectMatchCount(page, '2 entries');
  await expect(shownResults(page)).toHaveCount(2);

  await search(page, { account: 'Food' });
  await expectMatchCount(page, '2 entries');
  await expect(shownResults(page)).toHaveCount(2);
});

const CRITERIA = [
  { name: 'From', criteria: { from: '2026-06-20' }, count: '3 entries' },
  { name: 'To', criteria: { to: '2026-06-20' }, count: '2 entries' },
  { name: 'Account', criteria: { account: 'Cash' }, count: '3 entries' },
  { name: 'Description', criteria: { title: 'Lunch' }, count: '2 entries' },
  { name: 'Memo', criteria: { memo: 'alpha' }, count: '2 entries' },
  {
    name: 'a day range, an Account and a memo together',
    criteria: { from: '2026-06-15', to: '2026-06-30', account: 'Cash', memo: 'alpha' },
    count: '1 entry',
  },
  {
    name: 'a Description and an Account together',
    criteria: { title: 'Lunch', account: 'Food', from: '2026-06-11' },
    count: '1 entry',
  },
] as const;

for (const { name, criteria, count } of CRITERIA) {
  test(`follows the Search criterion ${name}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, SEARCHED);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});
    await expectMatchCount(page, '4 entries');

    await search(page, criteria);

    await expectMatchCount(page, count);
    await expect(shownResults(page)).toHaveCount(Number.parseInt(count, 10));
  });
}

test('states every match when more match than one Search page, and keeps it unchanged while further Search pages load', async ({
  page,
}) => {
  test.slow();
  const total = 120;
  await openSearchWith(page, total);
  await expectMatchCount(page, '120 entries');
  await expect(shownResults(page)).toHaveCount(SEARCH_PAGE_SIZE);

  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);
  await expectMatchCount(page, '120 entries');

  await loadNextResults(page, 2 * SEARCH_PAGE_SIZE, total);
  await expectMatchCount(page, '120 entries');
  await expectShownResults(page, memosFrom(total - 1, 0));
});

test('states every match beyond the Search result limit, unchanged through every Search page and at the limit message', async ({
  page,
}) => {
  test.slow();
  const perDay = 10;
  await openSearchWith(page, SEARCH_BULK_SIZE, perDay);
  await expectMatchCount(page, '1,010 entries');

  for (let loaded = SEARCH_PAGE_SIZE; loaded < SEARCH_RESULT_LIMIT; loaded += SEARCH_PAGE_SIZE) {
    await loadNextResults(page, loaded, loaded + SEARCH_PAGE_SIZE);
    await expectMatchCount(page, '1,010 entries');
  }

  await expect(shownResults(page)).toHaveCount(SEARCH_RESULT_LIMIT);
  await expect(showMoreResults(page)).toHaveCount(0);
  await expect(narrowingMessage(page)).toBeVisible();
  await expectMatchCount(page, '1,010 entries');
  await expect(shownResults(page).last()).toContainText(bulkMemo(SEARCH_BULK_SIZE - SEARCH_RESULT_LIMIT));
  await expect(shownResults(page).last()).toContainText(bulkDay(SEARCH_BULK_SIZE - SEARCH_RESULT_LIMIT, perDay));
});

test('shows the Match count of the default range on the visit with no query', async ({ page }) => {
  test.slow();
  await seedSearch(page, 60);
  await fixToday(page, '2026-01-15');

  await page.goto(ENTRY_SEARCH_PATH);

  await expectMatchCount(page, '60 entries');
  await expect(shownResults(page)).toHaveCount(SEARCH_PAGE_SIZE);
});

test("shows the Match count in an Account's Entry search opened from its name in Assets and liabilities", async ({
  page,
}) => {
  test.slow();
  await seedSearch(page, 120);

  await page.goto(`${ASSETS_AND_LIABILITIES_PATH}?date=2026-12-31`);
  await accountLink(page, 'Assets', 'Cash').click();

  await expect(page).toHaveURL((url) => url.pathname === ENTRY_SEARCH_PATH);
  await expectMatchCount(page, '120 entries');
});

test("never counts one User's Entries in another User's Match count", async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  try {
    const owner = await first.newPage();
    await signIn(owner, { accountsStartOn: BOOKS_OPEN });
    await postEntries(owner, [lunchOne, lunchTwo, pay]);
    await owner.goto(SEARCH_EVERYTHING);
    await expectMatchCount(owner, '3 entries');

    const other = await second.newPage();
    await signIn(other, { identifier: freshIdentifier(), accountsStartOn: BOOKS_OPEN });
    await other.goto(SEARCH_EVERYTHING);
    await expectMatchCount(other, '0 entries');

    await postEntries(other, [dinner]);
    await other.goto(SEARCH_EVERYTHING);
    await expectMatchCount(other, '1 entry');

    await owner.reload();
    await expectMatchCount(owner, '3 entries');
  } finally {
    await first.close();
    await second.close();
  }
});
