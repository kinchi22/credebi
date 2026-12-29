import { expect, test, type Page } from '@playwright/test';
import { entrySearchForm } from './entries';
import { resultFor } from './entry-search';
import { expectEntriesOnlyEverShownWithForm, letAnUnfaultedVisitFinishElsewhere, watchEntriesAgainstForm } from './form-arrival';
import { expectNoMatchCount } from './match-count';
import { ENTRY_SEARCH_PAGE, signInWithSeededEntries, type Seeded } from './progressive-pages';
import { injectFaults, type FaultModes, type Faults } from './section-faults';
import { busySections, sectionError, skeletonBlocks } from './section-states';

type Opened = {
  readonly faults: Faults;
  readonly memo: string;
};

type Visit = {
  readonly name: string;
  readonly open: (page: Page, faultModes: FaultModes) => Promise<Opened>;
};

async function signInWithEntriesAndFaults(page: Page): Promise<Seeded & { readonly faults: Faults }> {
  const seeded = await signInWithSeededEntries(page);
  await watchEntriesAgainstForm(page, 'Search entries', ENTRY_SEARCH_PAGE.second.figure(seeded));
  return { ...seeded, faults: await injectFaults(page) };
}

const VISITS: readonly Visit[] = [
  {
    name: 'a first visit',
    open: async (page, faultModes) => {
      const { faults, ...seeded } = await signInWithEntriesAndFaults(page);
      await faults.set(faultModes);
      await page.goto(ENTRY_SEARCH_PAGE.second.path, { waitUntil: 'commit' });
      return { faults, memo: ENTRY_SEARCH_PAGE.second.figure(seeded) };
    },
  },
  {
    name: 'a new search',
    open: async (page, faultModes) => {
      const { faults, ...seeded } = await signInWithEntriesAndFaults(page);
      await page.goto(ENTRY_SEARCH_PAGE.first.path);
      await expect(resultFor(page, ENTRY_SEARCH_PAGE.first.figure(seeded))).toBeVisible();
      await expect(busySections(page)).toHaveCount(0);
      await faults.set(faultModes);
      await ENTRY_SEARCH_PAGE.second.apply(page);
      return { faults, memo: ENTRY_SEARCH_PAGE.second.figure(seeded) };
    },
  },
];

for (const visit of VISITS) {
  test(`keeps the Results in their Skeleton while the search form is held on ${visit.name}, and shows both once it is released`, async ({ page }) => {
    const { faults, memo } = await visit.open(page, { 'entry-search.form': 'hold' });
    await letAnUnfaultedVisitFinishElsewhere(page, faults, [entrySearchForm, (elsewhere) => resultFor(elsewhere, memo)]);

    await expect(busySections(page)).toHaveCount(2);
    for (const section of await busySections(page).all()) {
      await expect(skeletonBlocks(section).first()).toBeVisible();
    }
    await expect(entrySearchForm(page)).toHaveCount(0);
    await expect(resultFor(page, memo)).toBeHidden();
    await expectNoMatchCount(page);

    await faults.release('entry-search.form');

    await expect(entrySearchForm(page)).toBeVisible();
    await expect(resultFor(page, memo)).toBeVisible();
    await expect(busySections(page)).toHaveCount(0);
    await expectEntriesOnlyEverShownWithForm(page);
  });

  test(`never shows the Results without the search form on ${visit.name}`, async ({ page }) => {
    const { memo } = await visit.open(page, {});

    await expect(resultFor(page, memo)).toBeVisible();
    await expect(entrySearchForm(page)).toBeVisible();
    await expect(busySections(page)).toHaveCount(0);
    await expectEntriesOnlyEverShownWithForm(page);
  });

  test(`shows the search form without waiting for the Results on ${visit.name}`, async ({ page }) => {
    const { faults, memo } = await visit.open(page, { 'entry-search.results': 'hold' });

    await expect(entrySearchForm(page)).toBeVisible();
    await expect(busySections(page)).toHaveCount(1);
    await expect(resultFor(page, memo)).toHaveCount(0);

    await faults.release('entry-search.results');

    await expect(resultFor(page, memo)).toBeVisible();
    await expect(entrySearchForm(page)).toBeVisible();
    await expect(busySections(page)).toHaveCount(0);
  });

  test(`shows the Results when the search form's read fails on ${visit.name}`, async ({ page }) => {
    const { memo } = await visit.open(page, { 'entry-search.form': 'fail' });

    await expect(sectionError(page)).toHaveCount(1);
    await expect(resultFor(page, memo)).toBeVisible();
    await expect(entrySearchForm(page)).toHaveCount(0);
    await expect(busySections(page)).toHaveCount(0);
  });
}
