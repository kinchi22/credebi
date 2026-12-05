import { expect, type Locator, type Page } from '@playwright/test';
import { bulkMemo, insertBulkEntries } from './bulk-entries';
import { DAY, entries, entryForm, escaped, submitTwoLineEntry, twoLine } from './entries';
import { BOOKS_OPEN, signIn } from './session';
import { setEntryFormMode } from './settings';

export const LOG_PAGE = 50;

export const LOG_LIMIT = 500;

export const BULK_SIZE = 510;

export const memosFrom = (first: number, last: number): readonly string[] =>
  Array.from({ length: first - last + 1 }, (_, offset) => bulkMemo(first - offset));

export const shown = (page: Page): Locator => entries(page).getByTestId('entry');

export const control = (page: Page): Locator =>
  entries(page).getByRole('button', { name: /^(show more|loading|try again)/i });

export const announcements = (page: Page): Locator => entries(page).getByRole('status');

export const searchLink = (page: Page): Locator => entries(page).getByRole('link', { name: /search/i });

export async function expectShown(page: Page, memos: readonly string[]): Promise<void> {
  await expect(shown(page)).toHaveText(memos.map((memo) => new RegExp(escaped(memo))));
}

export async function openLogWith(page: Page, count: number): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await setEntryFormMode(page, 'Two-line mode');
  await insertBulkEntries(page, count);
  await page.goto('/entries');
  await expect(shown(page).first()).toBeVisible();
}

export async function loadNext(page: Page, alreadyShown: number, expected: number): Promise<void> {
  await expect(shown(page)).toHaveCount(alreadyShown);
  await control(page).scrollIntoViewIfNeeded();
  await expect(shown(page)).toHaveCount(expected);
}

export async function loadUpTo(page: Page, size: number): Promise<void> {
  for (let loaded = LOG_PAGE; loaded < size; loaded += LOG_PAGE) {
    await loadNext(page, loaded, Math.min(loaded + LOG_PAGE, size));
  }
}

export async function postFromForm(page: Page, memo: string): Promise<void> {
  const form = entryForm(page);
  await submitTwoLineEntry(form, twoLine({ day: DAY, memo }));
  await expect(shown(page).first()).toContainText(memo);
}

const isServerAction = (request: { readonly method: () => string; readonly headers: () => Readonly<Record<string, string>> }): boolean =>
  request.method() === 'POST' && request.headers()['next-action'] !== undefined;

export type Loads = {
  readonly lift: () => void;
};

export async function failLoads(page: Page): Promise<Loads> {
  let failing = true;
  await page.route(
    (url) => url.pathname === '/entries',
    async (route) => {
      if (failing && isServerAction(route.request())) {
        await route.abort();
        return;
      }
      await route.fallback();
    },
  );
  return {
    lift: () => {
      failing = false;
    },
  };
}

export async function holdLoads(page: Page): Promise<Loads> {
  let release: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === '/entries',
    async (route) => {
      if (isServerAction(route.request())) await released;
      await route.fallback();
    },
  );
  return { lift: release };
}
