import { expect, test } from '@playwright/test';
import { expectShell, PAGES, signInWithSeededEntries, skeletonsWhileHeld } from './progressive-pages';
import { injectFaults } from './section-faults';
import { expectOnlyLoadingMessageExposed, loadingMessages, skeletonBlocks, visibleBusySections } from './section-states';

for (const view of PAGES) {
  for (const held of view.sections) {
    test(`${view.name}: marks ${held.id} busy with one status message and keeps its blocks out of the accessibility tree`, async ({ page }) => {
      await signInWithSeededEntries(page);
      await injectFaults(page, { [held.id]: 'hold' });

      await page.goto(view.path, { waitUntil: 'commit' });

      await expectShell(page, view);
      const busy = visibleBusySections(page);
      await expect(busy).toHaveCount(skeletonsWhileHeld(held));
      for (const section of await busy.all()) {
        await expect(loadingMessages(section)).toHaveCount(1);
        await expect(loadingMessages(section)).not.toHaveText('');
        await expect(skeletonBlocks(section).first()).toBeVisible();
        await expectOnlyLoadingMessageExposed(section);
      }
    });
  }
}
