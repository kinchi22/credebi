import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  type Account,
  AMOUNT,
  entrySearchForm,
  expectDebitAndCreditColumns,
  postEntries,
  TWELVE_THOUSAND_FIVE_HUNDRED,
  type TwoLineEntry,
} from './entries';
import { INVALID_DAY } from './day-input';
import { accountField, expectSearchRange, fromField, resultFor, results, search, toField } from './entry-search';
import { fixToday } from './date-presets';
import { ENTRY_SEARCH_PATH as SEARCH, ENTRY_SEARCH_WITH_QUERY, ENTRY_SEARCH_WITHOUT_QUERY } from './routes';
import { BOOKS_OPEN } from './accounts';
import { signIn, signInForSmoke } from './session';

const TODAY = '2026-09-15';

const posting = (
  debitAccount: Account,
  creditAccount: Account,
): Pick<TwoLineEntry, 'debitAccount' | 'creditAccount' | 'amount'> => ({
  debitAccount,
  creditAccount,
  amount: AMOUNT,
});

test('opens with no query on the month up to today, filled into From and To, and lists only Entries in it', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const before = `Before the month ${run}`;
  const opening = `Opening day ${run}`;
  const today = `Today ${run}`;
  const after = `Tomorrow ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-08-15', memo: before, ...posting('Food', 'Cash') },
    { day: '2026-08-16', memo: opening, ...posting('Food', 'Cash') },
    { day: '2026-09-15', memo: today, ...posting('Food', 'Cash') },
    { day: '2026-09-16', memo: after, ...posting('Food', 'Cash') },
  ]);

  await fixToday(page, TODAY);
  await page.goto(SEARCH);

  await expect(entrySearchForm(page)).toBeVisible();
  await expectSearchRange(page, '2026-08-16', '2026-09-15');
  await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);

  const openingResult = resultFor(page, opening);
  await expect(openingResult).toHaveCount(1);
  await expect(openingResult).toContainText('2026-08-16');
  await expect(openingResult.getByTestId('entry-line')).toHaveCount(2);
  await expect(openingResult.getByTestId('entry-total')).toContainText(TWELVE_THOUSAND_FIVE_HUNDRED);
  await expectDebitAndCreditColumns(results(page));

  await expect(resultFor(page, today)).toHaveCount(1);
  await expect(resultFor(page, before)).toHaveCount(0);
  await expect(resultFor(page, after)).toHaveCount(0);
  await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
});

test('opens on 31 March with a range from 1 March, as a month back has no 31st', async ({ page }) => {
  const run = randomUUID();
  const february = `End of February ${run}`;
  const march = `First of March ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-02-28', memo: february, ...posting('Food', 'Cash') },
    { day: '2026-03-01', memo: march, ...posting('Food', 'Cash') },
  ]);

  await fixToday(page, '2026-03-31');
  await page.goto(SEARCH);

  await expectSearchRange(page, '2026-03-01', '2026-03-31');
  await expect(resultFor(page, march)).toHaveCount(1);
  await expect(resultFor(page, february)).toHaveCount(0);
});

test('puts the criteria into the query when the User searches, and a reload keeps them', async ({ page }) => {
  const run = randomUUID();
  const june = `June ${run}`;
  const july = `July ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-15', memo: june, ...posting('Food', 'Cash') },
    { day: '2026-07-15', memo: july, ...posting('Food', 'Cash') },
  ]);

  await fixToday(page, TODAY);
  await page.goto(SEARCH);
  await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);

  await search(page, { from: '2026-06-01', to: '2026-06-30' });
  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
  await expect(resultFor(page, june)).toHaveCount(1);
  await expect(resultFor(page, july)).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL(ENTRY_SEARCH_WITH_QUERY);
  await expectSearchRange(page, '2026-06-01', '2026-06-30');
  await expect(resultFor(page, june)).toHaveCount(1);
  await expect(resultFor(page, july)).toHaveCount(0);
});

test('refuses an emptied From or To on submit with the invalid-day message and runs no search', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const recent = `Recent ${run}`;
  const old = `Old ${run}`;
  const future = `Future ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-09-01', memo: recent, ...posting('Food', 'Cash') },
    { day: '2020-01-01', memo: old, ...posting('Food', 'Cash') },
    { day: '2030-01-01', memo: future, ...posting('Food', 'Cash') },
  ]);

  await fixToday(page, TODAY);
  for (const field of [fromField, toField]) {
    await page.goto(SEARCH);
    await expect(resultFor(page, recent)).toHaveCount(1);

    await field(page).fill('');
    await entrySearchForm(page).getByRole('button', { name: 'Search' }).click();

    await expect(field(page)).toHaveJSProperty('validationMessage', INVALID_DAY);
    await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
    await expect(resultFor(page, recent)).toHaveCount(1);
    await expect(resultFor(page, old)).toHaveCount(0);
    await expect(resultFor(page, future)).toHaveCount(0);
  }
});

test('narrows the results to a day range, both of whose ends are included', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const before = `Last month ${run}`;
  const opening = `Opening day ${run}`;
  const closing = `Closing day ${run}`;
  const after = `Next month ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-05-31', memo: before, ...posting('Food', 'Cash') },
    { day: '2026-06-01', memo: opening, ...posting('Food', 'Cash') },
    { day: '2026-06-30', memo: closing, ...posting('Food', 'Cash') },
    { day: '2026-07-01', memo: after, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { from: '2026-06-01', to: '2026-06-30' });

  await expect(resultFor(page, opening)).toHaveCount(1);
  await expect(resultFor(page, closing)).toHaveCount(1);
  await expect(resultFor(page, before)).toHaveCount(0);
  await expect(resultFor(page, after)).toHaveCount(0);
});

test('matches an Entry through either of its Entry lines', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const debited = `Cash in ${run}`;
  const credited = `Cash out ${run}`;
  const untouched = `No cash ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-10', memo: debited, ...posting('Cash', 'Salary') },
    { day: '2026-06-11', memo: credited, ...posting('Food', 'Cash') },
    { day: '2026-06-12', memo: untouched, ...posting('Food', 'Credit card payable') },
  ]);

  await page.goto(SEARCH);
  await search(page, { account: 'Cash' });

  await expect(resultFor(page, debited)).toHaveCount(1);
  await expect(resultFor(page, credited)).toHaveCount(1);
  await expect(resultFor(page, untouched)).toHaveCount(0);
});

test('narrows the results to a memo substring, ignoring case', async ({ page }) => {
  const run = randomUUID();
  const beans = `Coffee beans ${run}`;
  const fare = `Rail fare ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-10', memo: beans, ...posting('Food', 'Cash') },
    { day: '2026-06-11', memo: fare, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { memo: 'coffee' });

  await expect(resultFor(page, beans)).toHaveCount(1);
  await expect(resultFor(page, fare)).toHaveCount(0);
});

test('narrows with the day range, the Account and the memo together', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const matching = `Rent June ${run}`;
  const wrongDay = `Rent July ${run}`;
  const wrongAccount = `Rent June on account ${run}`;
  const wrongMemo = `Fuel June ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-15', memo: matching, ...posting('Food', 'Cash') },
    { day: '2026-07-15', memo: wrongDay, ...posting('Food', 'Cash') },
    { day: '2026-06-15', memo: wrongAccount, ...posting('Food', 'Credit card payable') },
    { day: '2026-06-15', memo: wrongMemo, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { from: '2026-06-01', to: '2026-06-30', account: 'Cash', memo: 'rent' });

  await expect(resultFor(page, matching)).toHaveCount(1);
  await expect(resultFor(page, wrongDay)).toHaveCount(0);
  await expect(resultFor(page, wrongAccount)).toHaveCount(0);
  await expect(resultFor(page, wrongMemo)).toHaveCount(0);
});

test('keeps the criteria it searched with filled into the form', async ({ page }) => {
  const run = randomUUID();
  const memo = `Stationery ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-15', memo, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { from: '2026-06-01', to: '2026-06-30', account: 'Cash', memo: 'stationery' });

  await expect(resultFor(page, memo)).toHaveCount(1);

  const form = entrySearchForm(page);
  await expectSearchRange(page, '2026-06-01', '2026-06-30');
  await expect(accountField(page)).toHaveValue('Cash');
  await expect(form.getByLabel('Memo', { exact: true })).toHaveValue('stationery');
});

test('says that nothing matched, rather than rendering an empty region', async ({ page }) => {
  const run = randomUUID();
  const memo = `Ferry ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-15', memo, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { memo: `absent ${randomUUID()}` });

  await expect(results(page)).toContainText(/match/i);
  await expect(results(page).getByTestId('entry')).toHaveCount(0);
});

test('refuses a reversed day range, explains itself, and shows no list', async ({ page }) => {
  const run = randomUUID();
  const memo = `Ledger ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-15', memo, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { from: '2026-06-30', to: '2026-06-01' });

  await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
  await expect(results(page)).toHaveCount(0);
});

for (const [name, range] of [
  ['From', 'from=0000-12-31&to=2026-06-30'],
  ['To', 'from=0000-01-01&to=0000-12-31'],
] as const) {
  test(`refuses a ${name} in the year 0000 opened from the URL, explains itself, and shows no list`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });

    await page.goto(`${SEARCH}?${range}`);

    await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
    await expect(results(page)).toHaveCount(0);
  });
}

test("never shows one User's Entry in another User's results", async ({ browser }) => {
  const memo = `Private ${randomUUID()}`;

  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signIn(ownerPage, { accountsStartOn: BOOKS_OPEN });
  await postEntries(ownerPage, [
    { day: '2026-06-15', memo, ...posting('Food', 'Cash') },
  ]);
  await ownerPage.goto(SEARCH);
  await search(ownerPage, { memo });
  await expect(resultFor(ownerPage, memo)).toHaveCount(1);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage);
  await otherPage.goto(SEARCH);
  await search(otherPage, { memo });

  await expect(results(otherPage)).toContainText(/match/i);
  await expect(resultFor(otherPage, memo)).toHaveCount(0);

  await owner.close();
  await other.close();
});

test('orders the results as `/entries` does: latest day first, and within a day the latest entered', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const writtenFirst = `Morning ${run}`;
  const writtenSecond = `Afternoon ${run}`;
  const laterDay = `Next day ${run}`;

  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    { day: '2026-06-10', memo: writtenFirst, ...posting('Food', 'Cash') },
    { day: '2026-06-10', memo: writtenSecond, ...posting('Food', 'Cash') },
    { day: '2026-06-11', memo: laterDay, ...posting('Food', 'Cash') },
  ]);

  await page.goto(SEARCH);
  await search(page, { memo: run });

  const mine = results(page).getByTestId('entry').filter({ hasText: run });
  await expect(mine).toHaveCount(3);
  await expect(mine.nth(0)).toContainText(laterDay);
  await expect(mine.nth(1)).toContainText(writtenSecond);
  await expect(mine.nth(2)).toContainText(writtenFirst);
});

test('renders the Entry search page and its form', { tag: '@smoke' }, async ({ page, context, baseURL }) => {
  await signInForSmoke(page, context, baseURL);
  await page.goto(SEARCH);

  await expect(entrySearchForm(page)).toBeVisible();
  await expect(results(page)).toBeVisible();
});
