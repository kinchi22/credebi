import { expect, type Locator, type Page } from '@playwright/test';
import { bulkMemo, insertBulkEntries } from './bulk-entries';
import { DAY, entries, entryForm, escaped, submitTwoLineEntry, twoLine } from './entries';
import { abortServerActions, holdServerActions, type ServerActionInterception } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { setEntryFormMode } from './settings';

const ENTRIES_PATH = '/entries';

export const LOG_PAGE = 50;

export const LOG_LIMIT = 500;

export const BULK_SIZE = 510;

export const memosFrom = (first: number, last: number): readonly string[] =>
  Array.from({ length: first - last + 1 }, (_, offset) => bulkMemo(first - offset));

export const shownEntries = (page: Page): Locator => entries(page).getByTestId('entry');

export const showMoreControl = (page: Page): Locator =>
  entries(page).getByRole('button', { name: /^(show more|loading|try again)/i });

export const announcements = (page: Page): Locator => entries(page).getByRole('status');

export const searchLink = (page: Page): Locator => entries(page).getByRole('link', { name: /search/i });

export async function expectShown(page: Page, memos: readonly string[]): Promise<void> {
  await expect(shownEntries(page)).toHaveText(memos.map((memo) => new RegExp(escaped(memo))));
}

export async function openLogWith(page: Page, count: number): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await setEntryFormMode(page, 'Two-line mode');
  await insertBulkEntries(page, count);
  await page.goto('/entries');
  await expect(shownEntries(page).first()).toBeVisible();
}

export async function loadNext(page: Page, alreadyShown: number, expected: number): Promise<void> {
  await expect(shownEntries(page)).toHaveCount(alreadyShown);
  await showMoreControl(page).scrollIntoViewIfNeeded();
  await expect(shownEntries(page)).toHaveCount(expected);
}

export async function loadUpTo(page: Page, size: number): Promise<void> {
  for (let loaded = LOG_PAGE; loaded < size; loaded += LOG_PAGE) {
    await loadNext(page, loaded, Math.min(loaded + LOG_PAGE, size));
  }
}

export async function postFromForm(page: Page, memo: string): Promise<void> {
  const form = entryForm(page);
  await submitTwoLineEntry(form, twoLine({ day: DAY, memo }));
  await expect(shownEntries(page).first()).toContainText(memo);
}

export const failLoads = (page: Page): Promise<ServerActionInterception> => abortServerActions(page, ENTRIES_PATH);

export const holdLoads = (page: Page): Promise<ServerActionInterception> => holdServerActions(page, ENTRIES_PATH);

export async function loadUntilListed(page: Page, entry: Locator): Promise<void> {
  for (let loaded = LOG_PAGE; (await entry.count()) === 0; loaded += LOG_PAGE) {
    await loadNext(page, loaded, loaded + LOG_PAGE);
  }
}
