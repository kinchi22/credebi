import { expect, test } from '@playwright/test';
import { letAnUnfaultedVisitFinishElsewhere } from './form-arrival';
import { expectShell, holdsBack, PAGES, signInWithSeededEntries, skeletonsWhileHeld } from './progressive-pages';
import { injectFaults } from './section-faults';
import { busySections } from './section-states';

for (const view of PAGES) {
  for (const held of view.sections) {
    const others = view.sections.filter((section) => section !== held);
    const heldBack = others.filter((section) => holdsBack(held, section));
    const beside = heldBack.length === 0 ? 'every other section' : `the Skeleton of ${heldBack.map(({ id }) => id).join(' and ')}`;

    test(`${view.name}: shows the heading and ${beside} while ${held.id} shows its Skeleton, then its content once released`, async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      const faults = await injectFaults(page, { [held.id]: 'hold' });

      await page.goto(view.path, { waitUntil: 'commit' });

      await expectShell(page, view);
      if (heldBack.length > 0) {
        await letAnUnfaultedVisitFinishElsewhere(
          page,
          faults,
          view.sections.map((section) => (elsewhere) => section.content(elsewhere, seeded)),
        );
      }
      await expect(busySections(page)).toHaveCount(skeletonsWhileHeld(held));
      await expect(held.content(page, seeded)).toHaveCount(0);
      for (const other of others) {
        if (holdsBack(held, other)) await expect(other.content(page, seeded)).toBeHidden();
        else await expect(other.content(page, seeded)).toBeVisible();
      }

      await faults.release(held.id);

      await expect(held.content(page, seeded)).toBeVisible();
      for (const other of heldBack) await expect(other.content(page, seeded)).toBeVisible();
      await expect(busySections(page)).toHaveCount(0);
    });
  }
}
