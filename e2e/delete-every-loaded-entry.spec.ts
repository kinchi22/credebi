import { expect, test, type Page } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { fixToday } from './date-presets';
import { clickEmptySpace } from './entry-density';
import { seedSearch } from './entry-search-pages';
import { ENTRY_SEARCH, SURFACES, type Surface } from './entry-surfaces';
import { abortServerActionsBeyondDeletion, ENTRY_SEARCH_PATH, recordServerActionIds } from './routes';
import { confirmBulkDelete, selectAll } from './select-entries';

const REMAINING = 70;

const NEWEST_REMAINING = REMAINING - 1;

const COLD_VISIT_TODAY = '2026-01-15';

const ENTRY_SEARCH_COLD_VISIT: Surface = {
  ...ENTRY_SEARCH,
  name: 'Entry search with no query',
  openBulk: async (page, count) => {
    await seedSearch(page, count);
    await fixToday(page, COLD_VISIT_TODAY);
    await page.goto(ENTRY_SEARCH_PATH);
    await expect(ENTRY_SEARCH.shown(page).first()).toBeVisible();
  },
};

const SURFACES_AND_COLD_VISIT: readonly Surface[] = [...SURFACES, ENTRY_SEARCH_COLD_VISIT];

const WATCHED = '__listWasEmpty';

async function watchForEmptyList(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const rows = () => document.querySelectorAll('[data-testid="entry"]').length;
    window[${JSON.stringify(WATCHED)}] = rows() === 0;
    new MutationObserver(() => {
      if (rows() === 0) window[${JSON.stringify(WATCHED)}] = true;
    }).observe(document.body, { subtree: true, childList: true });
  })()`);
}

async function expectListNeverEmpty(page: Page): Promise<void> {
  expect(await page.evaluate(`window[${JSON.stringify(WATCHED)}]`)).toBe(false);
}

for (const surface of SURFACES_AND_COLD_VISIT) {
  test.describe(`deleting every loaded Entry in ${surface.name}`, () => {
    const selectLoaded = async (page: Page): Promise<void> => {
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
      await clickEmptySpace(surface.shown(page).first());
      await selectAll(page, surface.pageSize).click();
    };

    const firstRemaining = memosFrom(NEWEST_REMAINING, NEWEST_REMAINING - surface.pageSize + 1);

    test('shows the next Entries in one update, never an empty list, when more remain, and loads the rest with Show more', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await selectLoaded(page);
      await watchForEmptyList(page);

      await confirmBulkDelete(page, surface.pageSize);

      await surface.expectShown(page, firstRemaining);
      await expect(surface.empty(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveAccessibleName(/show more/i);

      await surface.loadNext(page, surface.pageSize, REMAINING);
      await surface.expectShown(page, memosFrom(NEWEST_REMAINING, 0));
      await expect(surface.showMore(page)).toHaveCount(0);
      await expect(surface.empty(page)).toHaveCount(0);
      await expectListNeverEmpty(page);
    });

    test('shows the empty message and no Show more when none remain', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize);
      await selectLoaded(page);

      await confirmBulkDelete(page, surface.pageSize);

      await expect(surface.empty(page)).toBeVisible();
      await expect(surface.shown(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveCount(0);
    });

    test('keeps the deleted Entries shown with the failure message and Try again when the reread fails, and ends in the remaining Entries after the retry', async ({ page }) => {
      test.slow();
      const called = recordServerActionIds(page);
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await selectLoaded(page);
      const failing = await abortServerActionsBeyondDeletion(page, surface.path, called());
      await watchForEmptyList(page);

      await confirmBulkDelete(page, surface.pageSize);

      await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
      await expect(page.getByRole('status').filter({ hasText: /could not be loaded/i })).toBeVisible();
      await surface.expectShown(page, memosFrom(surface.pageSize + REMAINING - 1, REMAINING));
      await expect(surface.empty(page)).toHaveCount(0);

      await expect.poll(failing.settled).toBe(true);
      failing.release();
      await surface.showMore(page).click();

      await surface.expectShown(page, memosFrom(NEWEST_REMAINING, 0));
      await expect(surface.showMore(page)).toHaveCount(0);
      await expect(surface.empty(page)).toHaveCount(0);
      await expectListNeverEmpty(page);
    });
  });
}
