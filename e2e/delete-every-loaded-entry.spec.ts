import { expect, test, type Page } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { fixToday } from './date-presets';
import { clickEmptySpace } from './entry-density';
import { seedSearch } from './entry-search-pages';
import { ENTRY_SEARCH, SURFACES, type Surface } from './entry-surfaces';
import { abortServerActionsAfter, ENTRY_SEARCH_PATH } from './routes';
import { bulkDelete, bulkDeleteDialog, selectAll } from './select-entries';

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

const ENTRY_SURFACES: readonly Surface[] = [...SURFACES, ENTRY_SEARCH_COLD_VISIT];

const WATCHED = '__emptyMessageSeen';

async function watchForEmptyMessage(page: Page, text: string): Promise<void> {
  await page.evaluate(
    ([flag, message]) => {
      const seen = (): boolean => (document.body.textContent ?? '').includes(message ?? '');
      Reflect.set(window, flag ?? '', seen());
      new MutationObserver(() => {
        if (seen()) Reflect.set(window, flag ?? '', true);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    },
    [WATCHED, text],
  );
}

async function expectEmptyMessageNeverSeen(page: Page): Promise<void> {
  expect(await page.evaluate((flag) => Reflect.get(window, flag) as boolean, WATCHED)).toBe(false);
}

for (const surface of ENTRY_SURFACES) {
  test.describe(`deleting every loaded Entry in ${surface.name}`, () => {
    const selectLoaded = async (page: Page): Promise<void> => {
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
      await clickEmptySpace(surface.shown(page).first());
      await selectAll(page, surface.pageSize).click();
    };

    const confirmDelete = async (page: Page): Promise<void> => {
      await bulkDelete(page, surface.pageSize).click();
      await bulkDeleteDialog(page, surface.pageSize).getByRole('button', { name: 'Delete', exact: true }).click();
    };

    const firstRemaining = memosFrom(NEWEST_REMAINING, NEWEST_REMAINING - surface.pageSize + 1);

    test('shows the next Entries in one update, never the empty message, when more remain, and loads the rest with Show more', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await selectLoaded(page);
      await watchForEmptyMessage(page, surface.emptyText);

      await confirmDelete(page);

      await surface.expectShown(page, firstRemaining);
      await expectEmptyMessageNeverSeen(page);
      await expect(surface.empty(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveAccessibleName(/show more/i);

      await surface.loadNext(page, surface.pageSize, REMAINING);
      await surface.expectShown(page, memosFrom(NEWEST_REMAINING, 0));
      await expect(surface.showMore(page)).toHaveCount(0);
      await expect(surface.empty(page)).toHaveCount(0);
    });

    test('shows the empty message and no Show more when none remain', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize);
      await selectLoaded(page);

      await confirmDelete(page);

      await expect(surface.empty(page)).toBeVisible();
      await expect(surface.shown(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveCount(0);
    });

    test('keeps the deleted Entries shown with the failure message and Try again when the reread fails, and ends in the next Entries after the retry', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await selectLoaded(page);
      const failing = await abortServerActionsAfter(page, surface.path, 1);
      await watchForEmptyMessage(page, surface.emptyText);

      await confirmDelete(page);

      await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
      await expect(page.getByRole('status').filter({ hasText: /could not be loaded/i })).toBeVisible();
      await surface.expectShown(page, memosFrom(surface.pageSize + REMAINING - 1, REMAINING));
      await expect(surface.empty(page)).toHaveCount(0);

      failing.release();
      await surface.showMore(page).click();

      await surface.expectShown(page, firstRemaining);
      await expectEmptyMessageNeverSeen(page);
      await expect(surface.showMore(page)).toHaveAccessibleName(/show more/i);
    });
  });
}
