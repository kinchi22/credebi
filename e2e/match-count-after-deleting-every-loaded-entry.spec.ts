import { expect, test } from '@playwright/test';
import { memosFrom } from './bulk-entries';
import { clickEmptySpace } from './entry-density';
import { ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT } from './entry-surfaces';
import { expectMatchCount } from './match-count';
import {
  abortServerActionsBeyondDeletion,
  holdServerActionsAfterTheNext,
  recordServerActionIds,
} from './routes';
import { confirmBulkDelete, selectAll } from './select-entries';

const REMAINING = 70;

const NEWEST_REMAINING = REMAINING - 1;

for (const surface of [ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT]) {
  const nextEntries = memosFrom(NEWEST_REMAINING, NEWEST_REMAINING - surface.pageSize + 1);

  const selectLoaded = async (page: Parameters<typeof surface.shown>[0]): Promise<void> => {
    await expect(surface.shown(page)).toHaveCount(surface.pageSize);
    await clickEmptySpace(surface.shown(page).first());
    await selectAll(page, surface.pageSize).click();
  };

  test.describe(`the Match count after every loaded Entry is deleted in ${surface.name}`, () => {
    test('is that of the Entries that remain, beside only the next Search page', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await expectMatchCount(page, `${String(surface.pageSize + REMAINING)} entries`);
      await selectLoaded(page);

      await confirmBulkDelete(page, surface.pageSize);

      await surface.expectShown(page, nextEntries);
      await expectMatchCount(page, `${String(REMAINING)} entries`);
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
    });

    test('is that of the Entries that remain, beside only the next Search page, when the reread failed and the retry loaded it', async ({
      page,
    }) => {
      test.slow();
      const called = recordServerActionIds(page);
      await surface.openBulk(page, surface.pageSize + REMAINING);
      await selectLoaded(page);
      const failing = await abortServerActionsBeyondDeletion(page, surface.path, called());

      await confirmBulkDelete(page, surface.pageSize);

      await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
      await expect.poll(failing.settled).toBe(true);
      failing.release();
      const held = await holdServerActionsAfterTheNext(page, surface.path);
      await surface.showMore(page).click();

      await surface.expectShown(page, nextEntries);
      await expectMatchCount(page, `${String(REMAINING)} entries`);
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
      held.release();
    });
  });
}
