import { expect, test, type Page } from '@playwright/test';
import { bulkMemo, memosFrom } from './bulk-entries';
import { escaped } from './entries';
import { clickEmptySpace } from './entry-density';
import { SURFACES } from './entry-surfaces';
import { confirmBulkDelete, selectAll } from './select-entries';


for (const surface of SURFACES) {
  test.describe(`deleting every loaded Entry in ${surface.name}`, () => {
    const emptyMessage = (page: Page) => page.getByText('No entries yet.', { exact: true });

    const deleteLoaded = async (page: Page): Promise<void> => {
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
      await clickEmptySpace(surface.shown(page).first());
      await selectAll(page, surface.pageSize).click();
      await confirmBulkDelete(page, surface.pageSize);
    };

    const expectShown = async (page: Page, memos: readonly string[]): Promise<void> => {
      await expect(surface.shown(page)).toHaveText(memos.map((memo) => new RegExp(escaped(memo))));
    };

    test('shows the next Entries by itself when every loaded Entry is deleted and more remain, and loads the rest with Show more', async ({ page }) => {
      test.slow();
      const total = 3 * surface.pageSize - 30;
      await surface.openBulk(page, total);
      const remaining = (total - 1) - surface.pageSize;

      await deleteLoaded(page);

      await expectShown(page, memosFrom(remaining, remaining - surface.pageSize + 1));
      await expect(emptyMessage(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveAccessibleName(/show more/i);

      await surface.loadNext(page, surface.pageSize, total - surface.pageSize);
      await expectShown(page, memosFrom(remaining, 0));
      await expect(surface.showMore(page)).toHaveCount(0);
      await expect(emptyMessage(page)).toHaveCount(0);
    });

    test('shows the empty message and no Show more when every loaded Entry is deleted and none remain', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize);

      await deleteLoaded(page);

      await expect(emptyMessage(page)).toBeVisible();
      await expect(surface.shown(page)).toHaveCount(0);
      await expect(surface.showMore(page)).toHaveCount(0);
      await expect(page.getByText(bulkMemo(0))).toHaveCount(0);
    });
  });
}
