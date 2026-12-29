import { expect, test } from '@playwright/test';
import { letAnUnfaultedVisitFinishElsewhere } from './form-arrival';
import { expectShell, holdsBack, PAGES, signInWithSeededEntries } from './progressive-pages';
import { injectFaults } from './section-faults';
import { busySections, visibleBusySections } from './section-states';

for (const view of PAGES) {
  for (const [index, first] of view.sections.entries()) {
    for (const second of view.sections.slice(index + 1)) {
      for (const [earlier, later] of [
        [first, second],
        [second, first],
      ] as const) {
        const heldBack = holdsBack(later, earlier);
        const outcome = heldBack
          ? `keeps ${earlier.id} in its Skeleton until ${later.id} is released when ${earlier.id} is released first`
          : `resolves ${earlier.id} and ${later.id} independently when ${earlier.id} is released first`;

        test(`${view.name}: ${outcome}`, async ({ page }) => {
          const seeded = await signInWithSeededEntries(page);
          const faults = await injectFaults(page, { [first.id]: 'hold', [second.id]: 'hold' });

          await page.goto(view.path, { waitUntil: 'commit' });

          await expectShell(page, view);
          await expect(visibleBusySections(page)).toHaveCount(2);

          await faults.release(earlier.id);
          if (heldBack) {
            await letAnUnfaultedVisitFinishElsewhere(
              page,
              faults,
              view.sections.map((section) => (elsewhere) => section.content(elsewhere, seeded)),
            );
          }

          if (heldBack) await expect(earlier.content(page, seeded)).toBeHidden();
          else await expect(earlier.content(page, seeded)).toBeVisible();
          await expect(visibleBusySections(page)).toHaveCount(heldBack ? 2 : 1);
          await expect(later.content(page, seeded)).toHaveCount(0);

          await faults.release(later.id);

          await expect(later.content(page, seeded)).toBeVisible();
          if (heldBack) await expect(earlier.content(page, seeded)).toBeVisible();
          await expect(busySections(page)).toHaveCount(0);
        });
      }
    }
  }
}
