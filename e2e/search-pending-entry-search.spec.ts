import { expect, test, type Page } from '@playwright/test';
import { ENTRY_SEARCH } from './entry-surfaces';
import { ACCOUNT_NOT_CHOSEN, accountField, resultFor } from './entry-search';
import { signInWithSeededEntries, type Seeded } from './progressive-pages';
import { abortServerActions, ENTRY_SEARCH_PATH } from './routes';
import { injectFaults } from './section-faults';
import { entriesNotLoaded, sectionError } from './section-states';
import {
  ENTRY_SEARCH_PENDING as SCREEN,
  expectPending,
  expectReady,
  LATE_FRAMES,
  stallNavigations,
  openHydrated,
  press,
  submitButton,
  submitQuery,
  watchNavigations,
  waitUntilHydrated,
} from './search-pending';
import { waitFrames } from './viewport';

async function openSearched(page: Page): Promise<Seeded> {
  const seeded = await signInWithSeededEntries(page);
  await openHydrated(page, SCREEN.view.second.path);
  await press(submitButton(page));
  await expect(page).toHaveURL(/[?&]memo=/);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
  await waitUntilHydrated(page);
  return seeded;
}

test('Entry search: a search that matches nothing shows the empty message and a usable submit', async ({ page }) => {
  const seeded = await signInWithSeededEntries(page);
  await openHydrated(page, SCREEN.view.second.path);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();

  await submitQuery(page, SCREEN, SCREEN.view.quietPath);

  await expect(ENTRY_SEARCH.empty(page)).toBeVisible();
  await expectReady(page, SCREEN);
});

test('Entry search: the submit stays as it was, and sends nothing, when an Account is not chosen from the list', async ({ page }) => {
  const seeded = await signInWithSeededEntries(page);
  await openHydrated(page, SCREEN.view.second.path);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
  const sent = watchNavigations(page, SCREEN);

  await accountField(page).fill('No such account');
  await press(submitButton(page));

  await expect(accountField(page)).toHaveJSProperty('validationMessage', ACCOUNT_NOT_CHOSEN);
  await expectReady(page, SCREEN);
  await waitFrames(page, LATE_FRAMES);
  expect(sent()).toBe(0);
  await accountField(page).fill('');
  await press(submitButton(page));
  await expect.poll(sent).toBe(1);
});

test('Entry search: the same Search criteria searched again keep the Entries shown while pending and after', async ({ page }) => {
  const seeded = await openSearched(page);
  const held = await stallNavigations(page, SCREEN);

  await press(submitButton(page));

  await expectPending(page, SCREEN);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
  await held.release();
  await expectReady(page, SCREEN);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
});

test('Entry search: a failed read of the same Search criteria keeps the Entries shown, with the failure message and no Section error', async ({ page }) => {
  const seeded = await openSearched(page);
  await injectFaults(page, { 'entry-search.results': 'fail' });
  await abortServerActions(page, ENTRY_SEARCH_PATH);
  const held = await stallNavigations(page, SCREEN);

  await press(submitButton(page));

  await expectPending(page, SCREEN);
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
  await held.release();
  await expect(entriesNotLoaded(page)).toBeVisible();
  await expect(resultFor(page, seeded.memoB)).toBeVisible();
  await expect(sectionError(page)).toHaveCount(0);
  await expectReady(page, SCREEN);
});
