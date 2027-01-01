import { expect, type Locator, type Page } from '@playwright/test';
import { fixToday } from './date-presets';
import { entries, entryForm, type Heading, listedHeading } from './entries';
import { expectShown, loadNext, LOG_PAGE, openLogWith, showMoreControl, shownEntries } from './entry-log-pages';
import { resultFor, results, search } from './entry-search';
import {
  expectShownResults,
  loadNextResults,
  openSearchWith,
  SEARCH_PAGE_SIZE,
  seedSearch,
  showMoreResults,
  shownResults,
} from './entry-search-pages';
import { expectFormTakesInput } from './loading-indicator';
import { ENTRIES_URL, ENTRY_SEARCH_PATH } from './routes';

export type Surface = {
  readonly name: string;
  readonly heading: (page: Page) => Locator;
  readonly open: (page: Page) => Promise<void>;
  readonly openBulk: (page: Page, count: number) => Promise<void>;
  readonly entry: (page: Page, heading: Heading) => Locator;
  readonly shown: (page: Page) => Locator;
  readonly showMore: (page: Page) => Locator;
  readonly expectShown: (page: Page, memos: readonly string[]) => Promise<void>;
  readonly empty: (page: Page) => Locator;
  readonly loadNext: (page: Page, alreadyShown: number, expected: number) => Promise<void>;
  readonly url: RegExp;
  readonly path: string;
  readonly pageSize: number;
};

export const ENTRY_LOG: Surface = {
  name: 'the Entry log',
  heading: (page) => page.getByRole('heading', { level: 1, name: 'Entries', exact: true }),
  open: async (page) => {
    await page.goto('/entries');
    await expect(entries(page)).toBeVisible();
    await expectFormTakesInput(entryForm(page));
  },
  openBulk: openLogWith,
  entry: listedHeading,
  shown: shownEntries,
  showMore: showMoreControl,
  expectShown,
  empty: (page) => page.getByText('No entries yet.', { exact: true }),
  loadNext,
  url: ENTRIES_URL,
  path: '/entries',
  pageSize: LOG_PAGE,
};

export const ENTRY_SEARCH: Surface = {
  name: 'Entry search',
  heading: (page) => page.getByRole('heading', { level: 1, name: 'Entry search', exact: true }),
  open: async (page) => {
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});
    await expect(results(page)).toBeVisible();
  },
  openBulk: (page, count) => openSearchWith(page, count),
  entry: (page, heading) => resultFor(page, heading.memo),
  shown: shownResults,
  showMore: showMoreResults,
  expectShown: expectShownResults,
  empty: (page) => results(page).getByText('Nothing matched what you asked for.', { exact: true }),
  loadNext: loadNextResults,
  url: /\/entries\/search/,
  path: ENTRY_SEARCH_PATH,
  pageSize: SEARCH_PAGE_SIZE,
};

export const ENTRY_SEARCH_QUERIED: Surface = { ...ENTRY_SEARCH, name: 'Entry search with a query' };

export const COLD_VISIT_TODAY = '2026-01-15';

const openColdVisit = async (page: Page): Promise<void> => {
  await fixToday(page, COLD_VISIT_TODAY);
  await page.goto(ENTRY_SEARCH_PATH);
  await expect(shownResults(page).first()).toBeVisible();
};

export const ENTRY_SEARCH_COLD_VISIT: Surface = {
  ...ENTRY_SEARCH,
  name: 'Entry search with no query',
  open: openColdVisit,
  openBulk: async (page, count) => {
    await seedSearch(page, count);
    await openColdVisit(page);
  },
};

export const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];

export const SURFACES_AND_COLD_VISIT: readonly Surface[] = [
  ENTRY_LOG,
  ENTRY_SEARCH_QUERIED,
  ENTRY_SEARCH_COLD_VISIT,
];
