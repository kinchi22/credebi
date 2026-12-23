import { expect, test } from '@playwright/test';
import { CHANGES, expectAnnounced, expectEntries, openWithThree } from './entry-changes';
import { ENTRY_SEARCH_COLD_VISIT as SURFACE } from './entry-surfaces';
import { abortEveryReadAfterTheChange, ENTRY_SEARCH_PATH } from './routes';
import { injectFaults } from './section-faults';
import { entriesNotLoaded, sectionError, tryAgain } from './section-states';
import { BOOKS_OPEN, signIn } from './session';

test('shows the Section error when the first default search of a visit to Entry search with no query fails', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await injectFaults(page, { 'entry-search.results': 'fail' });

  await page.goto(ENTRY_SEARCH_PATH);

  await expect(sectionError(page)).toContainText('Results');
  await expect(tryAgain(page)).toHaveCount(1);
});

for (const change of CHANGES) {
  test.describe(`${change.name} in Entry search with no query`, () => {
    test('keeps the Entries shown, with the failure message and Try again, while every later read fails, and Try again shows the current Entries by rereading them, even while the default search still fails', async ({ page }) => {
      test.slow();
      const listed = await openWithThree(page, SURFACE);
      const commit = await change.prepare(page, SURFACE, listed);
      const failing = await abortEveryReadAfterTheChange(page, ENTRY_SEARCH_PATH);

      await commit();

      await expect(SURFACE.showMore(page)).toHaveAccessibleName(/try again/i);
      await expect(entriesNotLoaded(page)).toBeVisible();
      await expectEntries(page, SURFACE, listed);
      await expect(sectionError(page)).toHaveCount(0);
      await expectAnnounced(page, change);

      await expect.poll(failing.settled).toBe(true);
      failing.release();
      await injectFaults(page, { 'entry-search.results': 'fail' });
      await SURFACE.showMore(page).click();

      await expectEntries(page, SURFACE, change.current(listed));
      for (const heading of change.gone(listed)) await expect(SURFACE.entry(page, heading)).toHaveCount(0);
      await expect(entriesNotLoaded(page)).toHaveCount(0);
      await expect(tryAgain(page)).toHaveCount(0);
      await expect(sectionError(page)).toHaveCount(0);
    });

    test('brings the list up to date with no Section error when only the default search fails', async ({ page }) => {
      test.slow();
      const listed = await openWithThree(page, SURFACE);
      const commit = await change.prepare(page, SURFACE, listed);
      await injectFaults(page, { 'entry-search.results': 'fail' });

      await commit();

      await expectEntries(page, SURFACE, change.current(listed));
      for (const heading of change.gone(listed)) await expect(SURFACE.entry(page, heading)).toHaveCount(0);
      await expect(sectionError(page)).toHaveCount(0);
      await expect(tryAgain(page)).toHaveCount(0);
      await expect(entriesNotLoaded(page)).toHaveCount(0);
      await expectAnnounced(page, change);
    });
  });
}
