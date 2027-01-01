import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { accountLineLink } from './account-type-cues';
import { dated } from './assets-and-liabilities';
import { fixToday } from './date-presets';
import { INVALID_DAY, shownDay } from './day-input';
import {
  type Account,
  AMOUNT,
  entryOn,
  entrySearchForm,
  listedEntry,
  postEntries,
  titleField,
  type TwoLineEntry,
} from './entries';
import {
  accountField,
  expectSearchRange,
  fromField,
  resultFor,
  search,
  searchButton,
  toField,
} from './entry-search';
import { holdScripts } from './hydration';
import { periodFrom, periodTo, showButton } from './income-statement';
import { tabTo } from './language';
import { accountLink } from './report-tables';
import {
  ENTRY_SEARCH_PATH,
  ENTRY_SEARCH_WITHOUT_QUERY,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_WITHOUT_QUERY,
  queryOf,
  submitAndAwaitQuery,
  UUID_V7,
} from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE, waitFrames, WIDE } from './viewport';
import { expectFormTakesInput } from './loading-indicator';

const TODAY = '2026-09-15';

const DEFAULT_RANGE = { from: '2026-08-16', to: TODAY };

type SearchRange = { readonly from?: string; readonly to?: string };

const DAYS = {
  before: '2026-08-15',
  opening: '2026-08-16',
  middle: '2026-09-01',
  today: TODAY,
  after: '2026-09-16',
} as const;

type FoodEntry = keyof typeof DAYS;

type EntryKey = FoodEntry | 'elsewhere';

type Posted = { readonly run: string; readonly memos: Readonly<Record<EntryKey, string>> };

const FOOD_ENTRIES: readonly FoodEntry[] = ['before', 'opening', 'middle', 'today', 'after'];

async function signInWithEntries(page: Page): Promise<Posted> {
  const run = randomUUID();
  const memos: Posted['memos'] = {
    before: `Before ${run}`,
    opening: `Opening ${run}`,
    middle: `Middle ${run}`,
    today: `Today ${run}`,
    after: `After ${run}`,
    elsewhere: `Elsewhere ${run}`,
  };
  const food = (name: FoodEntry): TwoLineEntry => ({
    ...entryOn(DAYS[name], memos[name], 'Food', 'Cash', AMOUNT),
    title: name === 'middle' ? 'Lunch' : '',
  });
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    ...FOOD_ENTRIES.map(food),
    entryOn(DAYS.middle, memos.elsewhere, 'Bank deposits', 'Opening balance equity', AMOUNT),
  ]);
  return { run, memos };
}

const foodLink = (entry: Locator): Locator => accountLineLink(entry, 'Food', 'Debit');

const cashLink = (entry: Locator): Locator => accountLineLink(entry, 'Cash', 'Credit');

const memoField = (page: Page): Locator => entrySearchForm(page).getByLabel('Memo', { exact: true });

async function expectAccountSearch(page: Page, account: Account, range: SearchRange): Promise<void> {
  await expect(accountField(page)).toHaveValue(account);
  await expect(page).toHaveURL((url) => {
    const query = url.searchParams;
    return (
      url.pathname === ENTRY_SEARCH_PATH &&
      UUID_V7.test(query.get('account') ?? '') &&
      query.get('from') === (range.from ?? null) &&
      query.get('to') === (range.to ?? null) &&
      !query.has('title') &&
      !query.has('memo')
    );
  });
  await expect(fromField(page)).toHaveValue(shownDay(range.from ?? ''));
  await expect(toField(page)).toHaveValue(shownDay(range.to ?? ''));
  await expect(titleField(entrySearchForm(page))).toHaveValue('');
  await expect(memoField(page)).toHaveValue('');
}

async function expectListed(page: Page, { memos }: Posted, listed: readonly EntryKey[]): Promise<void> {
  for (const name of listed) await expect(resultFor(page, memos[name]), `${name} is listed`).toHaveCount(1);
  for (const name of Object.keys(memos) as EntryKey[]) {
    if (!listed.includes(name)) await expect(resultFor(page, memos[name]), `${name} is not listed`).toHaveCount(0);
  }
}

async function openLogOnToday(page: Page): Promise<Posted> {
  const posted = await signInWithEntries(page);
  await fixToday(page, TODAY);
  await page.goto('/entries');
  return posted;
}

async function expectDefaultRangeSearch(page: Page, posted: Posted, account: Account): Promise<void> {
  await expectAccountSearch(page, account, DEFAULT_RANGE);
  await expectListed(page, posted, ['opening', 'middle', 'today']);
}

test.describe('from the Entry log', () => {
  test('opens the Entry search of a clicked Account on the last month up to the browser day, and lists no Entry outside it', async ({ page }) => {
    await page.setViewportSize(WIDE);
    const posted = await openLogOnToday(page);

    await foodLink(listedEntry(page, posted.memos.middle)).click();

    await expectDefaultRangeSearch(page, posted, 'Food');
  });

  test('opens the same range from a Credit side link', async ({ page }) => {
    await page.setViewportSize(WIDE);
    const posted = await openLogOnToday(page);

    await cashLink(listedEntry(page, posted.memos.middle)).click();

    await expectDefaultRangeSearch(page, posted, 'Cash');
  });

  test('opens the same range when Enter is pressed on a focused Account link', async ({ page }) => {
    await page.setViewportSize(WIDE);
    const posted = await openLogOnToday(page);
    const link = foodLink(listedEntry(page, posted.memos.middle));

    await tabTo(page, link);
    await page.keyboard.press('Enter');

    await expectDefaultRangeSearch(page, posted, 'Food');
  });

  test.describe('by touch on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('opens the same range when an Account link is tapped at 390px', { tag: '@webkit' }, async ({ page }) => {
      const posted = await openLogOnToday(page);

      await foodLink(listedEntry(page, posted.memos.middle)).tap();

      await expectDefaultRangeSearch(page, posted, 'Food');
    });
  });

  test('shows Account names with no link in the page as the server sends it, and links them once the page is ready', async ({ page }) => {
    const posted = await signInWithEntries(page);
    const scripts = await holdScripts(page);
    await page.goto('/entries', { waitUntil: 'commit' });
    const entry = listedEntry(page, posted.memos.middle);
    const lines = entry.getByTestId('entry-line');

    await expect(lines.filter({ hasText: 'Food' })).toBeVisible();
    await expect(lines.filter({ hasText: 'Cash' })).toBeVisible();
    await expect(entry.getByRole('link')).toHaveCount(0);

    await scripts.release();
    await expect(foodLink(entry)).toBeVisible();
    await expect(cashLink(entry)).toBeVisible();
  });
});

test.describe('from Entry search', () => {
  const APPLIED = { from: '2026-08-15', to: '2026-09-01' };

  async function openAppliedSearch(page: Page): Promise<Posted> {
    const posted = await signInWithEntries(page);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, APPLIED);
    return posted;
  }

  async function expectAppliedRangeSearch(page: Page, posted: Posted): Promise<void> {
    await expectAccountSearch(page, 'Food', APPLIED);
    await expectListed(page, posted, ['before', 'opening', 'middle']);
  }

  test('keeps the applied range when Enter is pressed on a focused Account link', async ({ page }) => {
    await page.setViewportSize(WIDE);
    const posted = await openAppliedSearch(page);
    const link = foodLink(resultFor(page, posted.memos.middle));

    await tabTo(page, link);
    await page.keyboard.press('Enter');

    await expectAppliedRangeSearch(page, posted);
  });

  test.describe('by touch on a phone', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('keeps the applied range when an Account link is tapped at 390px', { tag: '@webkit' }, async ({ page }) => {
      const posted = await openAppliedSearch(page);

      await foodLink(resultFor(page, posted.memos.middle)).tap();

      await expectAppliedRangeSearch(page, posted);
    });
  });

  test('keeps both ends of the applied range, replaces the Account and drops the Title and the memo', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, { ...APPLIED, account: 'Cash', title: 'Lunch', memo: posted.run });
    await expectListed(page, posted, ['middle']);

    await foodLink(resultFor(page, posted.memos.middle)).click();

    await expectAccountSearch(page, 'Food', APPLIED);
    await expectListed(page, posted, ['before', 'opening', 'middle']);
  });

  const OPEN_RANGES: readonly { readonly name: string; readonly range: SearchRange; readonly listed: readonly EntryKey[] }[] = [
    { name: 'only an end day', range: { to: DAYS.middle }, listed: ['before', 'opening', 'middle'] },
    { name: 'only a start day', range: { from: DAYS.middle }, listed: ['middle', 'today', 'after'] },
    { name: 'neither end', range: {}, listed: FOOD_ENTRIES },
  ];

  for (const { name, range, listed } of OPEN_RANGES) {
    test(`keeps a search with ${name} as it is`, async ({ page }) => {
      const posted = await signInWithEntries(page);
      await fixToday(page, TODAY);
      const query = new URLSearchParams({ ...range, memo: posted.run });
      await page.goto(`${ENTRY_SEARCH_PATH}?${query.toString()}`);

      await foodLink(resultFor(page, posted.memos.middle)).click();

      await expectAccountSearch(page, 'Food', range);
      await expectListed(page, posted, listed);
    });
  }

  test('keeps only the end day of a search opened from an Account on Assets and liabilities', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await fixToday(page, TODAY);
    await page.goto(dated(DAYS.middle));
    await accountLink(page, 'Assets', 'Cash').click();
    await expectAccountSearch(page, 'Cash', { to: DAYS.middle });

    await foodLink(resultFor(page, posted.memos.middle)).click();

    await expectAccountSearch(page, 'Food', { to: DAYS.middle });
    await expectListed(page, posted, ['before', 'opening', 'middle']);
  });

  test('keeps the range shown in From and To on a visit with no query', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await fixToday(page, TODAY);
    await page.goto(ENTRY_SEARCH_PATH);
    await expectSearchRange(page, DEFAULT_RANGE.from, DEFAULT_RANGE.to);
    await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);

    await foodLink(resultFor(page, posted.memos.middle)).click();

    await expectDefaultRangeSearch(page, posted, 'Food');
  });

  test('keeps the applied range when From and To were changed but not searched', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, APPLIED);
    await expectListed(page, posted, ['before', 'opening', 'middle', 'elsewhere']);

    await fromField(page).fill(DAYS.middle);
    await toField(page).fill(DAYS.after);
    await foodLink(resultFor(page, posted.memos.middle)).click();

    await expectAccountSearch(page, 'Food', APPLIED);
    await expectListed(page, posted, ['before', 'opening', 'middle']);
  });

  test('keeps the same range through two Account links followed in turn', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, APPLIED);

    await foodLink(resultFor(page, posted.memos.middle)).click();
    await expectAccountSearch(page, 'Food', APPLIED);
    await cashLink(resultFor(page, posted.memos.middle)).click();

    await expectAccountSearch(page, 'Cash', APPLIED);
    await expectListed(page, posted, ['before', 'opening', 'middle']);
  });
});

test.describe('the Entry search form', () => {
  const EMPTY_ENDS: readonly { readonly name: string; readonly from: string; readonly to: string; readonly listed: readonly EntryKey[] }[] = [
    { name: 'From empty', from: '', to: DAYS.middle, listed: ['before', 'opening', 'middle', 'elsewhere'] },
    { name: 'To empty', from: DAYS.middle, to: '', listed: ['middle', 'today', 'after', 'elsewhere'] },
    { name: 'From and To empty', from: '', to: '', listed: [...FOOD_ENTRIES, 'elsewhere'] },
  ];

  for (const { name, from, to, listed } of EMPTY_ENDS) {
    test(`searches with ${name}, narrowing nothing on an empty end`, async ({ page }) => {
      const posted = await signInWithEntries(page);
      await fixToday(page, TODAY);
      await page.goto(ENTRY_SEARCH_PATH);
      await expectSearchRange(page, DEFAULT_RANGE.from, DEFAULT_RANGE.to);

      await search(page, { from, to, memo: posted.run });

      await expectListed(page, posted, listed);
      await expect(fromField(page)).toHaveValue(shownDay(from));
      await expect(toField(page)).toHaveValue(shownDay(to));
    });
  }

  test('adds a memo to a search opened from Assets and liabilities and searches with From still empty', async ({ page }) => {
    const posted = await signInWithEntries(page);
    await page.goto(dated(DAYS.middle));
    await accountLink(page, 'Assets', 'Cash').click();
    await expectListed(page, posted, ['before', 'opening', 'middle']);

    await expectFormTakesInput(entrySearchForm(page));
    await memoField(page).fill(posted.memos.opening);
    await submitAndAwaitQuery(page, entrySearchForm(page), searchButton(page));

    await expectListed(page, posted, ['opening']);
    await expect(fromField(page)).toHaveValue('');
    await expect(toField(page)).toHaveValue(shownDay(DAYS.middle));
    expect(queryOf(page).get('to')).toBe(DAYS.middle);
  });

  for (const [end, field] of [['From', fromField], ['To', toField]] as const) {
    for (const [kind, typed] of [['a partly typed day', '202609'], ['a day that does not exist', '20260230']] as const) {
      test(`refuses ${kind} in ${end} with the invalid-day message and runs no search`, async ({ page }) => {
        const posted = await signInWithEntries(page);
        await fixToday(page, TODAY);
        await page.goto(ENTRY_SEARCH_PATH);
        const listed = ['opening', 'middle', 'today', 'elsewhere'] as const;
        await expectListed(page, posted, listed);

        await expectFormTakesInput(field(page));
        await field(page).fill(typed);
        await searchButton(page).click();

        await expect(field(page)).toHaveJSProperty('validationMessage', INVALID_DAY);
        await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
        await expect(field(page)).toHaveValue(typed);
        await waitFrames(page, 20);
        await expect(page).toHaveURL(ENTRY_SEARCH_WITHOUT_QUERY);
        await expectListed(page, posted, listed);
      });
    }
  }
});

for (const [end, field] of [['From', periodFrom], ['To', periodTo]] as const) {
  test(`still refuses an empty ${end} on the Income statement`, async ({ page }) => {
    await signIn(page);
    await page.goto(INCOME_STATEMENT_PATH);
    await expect(field(page)).not.toHaveValue('');

    await field(page).fill('');
    await showButton(page).click();

    await expect(field(page)).toHaveJSProperty('validationMessage', INVALID_DAY);
    await expect(page).toHaveURL(INCOME_STATEMENT_WITHOUT_QUERY);
  });
}
