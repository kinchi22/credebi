import { expect, test, type Page } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { fixToday } from './date-presets';
import { clickEmptySpace } from './entry-density';
import { seedSearch } from './entry-search-pages';
import { ENTRY_SEARCH, type Surface } from './entry-surfaces';
import { expectMatchCount } from './match-count';
import { ENTRY_SEARCH_PATH } from './routes';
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

for (const surface of [ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT]) {
  test(`shows the next Entries with the Match count of those that remain after every loaded Entry is deleted in ${surface.name}`, async ({
    page,
  }: {
    page: Page;
  }) => {
    test.slow();
    await surface.openBulk(page, surface.pageSize + REMAINING);
    await expectMatchCount(page, `${String(surface.pageSize + REMAINING)} entries`);
    await expect(surface.shown(page)).toHaveCount(surface.pageSize);
    await clickEmptySpace(surface.shown(page).first());
    await selectAll(page, surface.pageSize).click();

    await confirmBulkDelete(page, surface.pageSize);

    await surface.expectShown(page, memosFrom(NEWEST_REMAINING, NEWEST_REMAINING - surface.pageSize + 1));
    await expectMatchCount(page, `${String(REMAINING)} entries`);
  });
}
