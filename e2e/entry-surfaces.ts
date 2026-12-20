import { expect, type Locator, type Page } from '@playwright/test';
import { entries, type Heading, listedHeading } from './entries';
import { expectShown, loadNext, LOG_PAGE, openLogWith, showMoreControl, shownEntries } from './entry-log-pages';
import { resultFor, results, search } from './entry-search';
import {
  expectShownResults,
  loadNextResults,
  openSearchWith,
  SEARCH_PAGE_SIZE,
  showMoreResults,
  shownResults,
} from './entry-search-pages';
import { ENTRIES_URL, ENTRY_SEARCH_PATH } from './routes';

export type Surface = {
  readonly name: string;
  readonly open: (page: Page) => Promise<void>;
  readonly openBulk: (page: Page, count: number) => Promise<void>;
  readonly entry: (page: Page, heading: Heading) => Locator;
  readonly shown: (page: Page) => Locator;
  readonly showMore: (page: Page) => Locator;
  readonly expectShown: (page: Page, memos: readonly string[]) => Promise<void>;
  readonly emptyText: string;
  readonly empty: (page: Page) => Locator;
  readonly loadNext: (page: Page, alreadyShown: number, expected: number) => Promise<void>;
  readonly url: RegExp;
  readonly path: string;
  readonly pageSize: number;
};

export const ENTRY_LOG: Surface = {
  name: 'the Entry log',
  open: async (page) => {
    await page.goto('/entries');
    await expect(entries(page)).toBeVisible();
  },
  openBulk: openLogWith,
  entry: listedHeading,
  shown: shownEntries,
  showMore: showMoreControl,
  expectShown,
  emptyText: 'No entries yet.',
  empty: (page) => page.getByText('No entries yet.', { exact: true }),
  loadNext,
  url: ENTRIES_URL,
  path: '/entries',
  pageSize: LOG_PAGE,
};

export const ENTRY_SEARCH: Surface = {
  name: 'Entry search',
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
  emptyText: 'Nothing matched what you asked for.',
  empty: (page) => results(page).getByText('Nothing matched what you asked for.', { exact: true }),
  loadNext: loadNextResults,
  url: /\/entries\/search/,
  path: ENTRY_SEARCH_PATH,
  pageSize: SEARCH_PAGE_SIZE,
};

export const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];
