import { expect, type Locator, type Page } from "@playwright/test";
import { bulkMemo, insertBulkEntries } from "./bulk-entries";
import { escaped } from "./entries";
import { EARLIEST, LATEST, results } from "./entry-search";
import {
  abortServerActions,
  ENTRY_SEARCH_PATH,
  holdServerActions,
  rangePath,
  type ServerActionInterception,
} from "./routes";
import { BOOKS_OPEN, signIn } from "./session";

export const SEARCH_PAGE = 50;

export const SEARCH_RESULT_LIMIT = 1000;

export const BULK_SIZE = 1010;

export const SEARCH_EVERYTHING = rangePath(ENTRY_SEARCH_PATH, EARLIEST, LATEST);

export const NARROWING_MESSAGE = /to on or before/i;

export const memosFrom = (first: number, last: number): readonly string[] =>
  Array.from({ length: first - last + 1 }, (_, offset) =>
    bulkMemo(first - offset),
  );

export const shownResults = (page: Page): Locator =>
  results(page).getByTestId("entry");

export const showMoreResults = (page: Page): Locator =>
  results(page).getByRole("button", {
    name: /^(show more|loading|try again)/i,
  });

export const resultsStatus = (page: Page): Locator =>
  results(page).getByRole("status");

export const narrowingMessage = (page: Page): Locator =>
  results(page).getByText(NARROWING_MESSAGE);

export async function expectShownResults(
  page: Page,
  memos: readonly string[],
): Promise<void> {
  await expect(shownResults(page)).toHaveText(
    memos.map((memo) => new RegExp(escaped(memo))),
  );
}

export async function seedSearch(
  page: Page,
  count: number,
  entriesPerDay?: number,
): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await insertBulkEntries(page, count, entriesPerDay);
}

export async function openSearchWith(
  page: Page,
  count: number,
  entriesPerDay?: number,
  path: string = SEARCH_EVERYTHING,
): Promise<void> {
  await seedSearch(page, count, entriesPerDay);
  await page.goto(path);
  await expect(shownResults(page).first()).toBeVisible();
}

export async function loadNextResults(
  page: Page,
  alreadyShown: number,
  expected: number,
): Promise<void> {
  await expect(shownResults(page)).toHaveCount(alreadyShown);
  await showMoreResults(page).scrollIntoViewIfNeeded();
  await expect(shownResults(page)).toHaveCount(expected);
}

export async function loadResultsUpTo(page: Page, size: number): Promise<void> {
  for (let loaded = SEARCH_PAGE; loaded < size; loaded += SEARCH_PAGE) {
    await loadNextResults(page, loaded, Math.min(loaded + SEARCH_PAGE, size));
  }
}

export const failSearchLoads = (
  page: Page,
): Promise<ServerActionInterception> =>
  abortServerActions(page, ENTRY_SEARCH_PATH);

export const holdSearchLoads = (
  page: Page,
): Promise<ServerActionInterception> =>
  holdServerActions(page, ENTRY_SEARCH_PATH);
