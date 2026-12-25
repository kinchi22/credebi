import { expect, test, type Page } from '@playwright/test';
import { entrySearchForm } from './entries';
import { resultFor, search } from './entry-search';
import { expectNoMatchCount } from './match-count';
import { signInWithSeededEntries, type Seeded } from './progressive-pages';
import { ENTRY_SEARCH_PATH, rangePath } from './routes';
import { injectFaults, type FaultModes, type Faults } from './section-faults';
import { busySections, sectionError, skeletonBlocks } from './section-states';

const MAY = { from: '2026-05-01', to: '2026-05-31' };

const JUNE = { from: '2026-06-01', to: '2026-06-30' };

type Opened = {
  readonly faults: Faults;
  readonly memo: string;
};

type Visit = {
  readonly name: string;
  readonly open: (page: Page, held: FaultModes) => Promise<Opened>;
};

async function signedInWith(page: Page): Promise<Seeded & { readonly faults: Faults }> {
  const seeded = await signInWithSeededEntries(page);
  return { ...seeded, faults: await injectFaults(page) };
}

const VISITS: readonly Visit[] = [
  {
    name: 'a first visit',
    open: async (page, held) => {
      const { memoB, faults } = await signedInWith(page);
      await faults.set(held);
      await page.goto(rangePath(ENTRY_SEARCH_PATH, JUNE.from, JUNE.to), { waitUntil: 'commit' });
      return { faults, memo: memoB };
    },
  },
  {
    name: 'a new search',
    open: async (page, held) => {
      const { memoA, memoB, faults } = await signedInWith(page);
      await page.goto(rangePath(ENTRY_SEARCH_PATH, MAY.from, MAY.to));
      await expect(resultFor(page, memoA)).toBeVisible();
      await expect(busySections(page)).toHaveCount(0);
      await faults.set(held);
      await search(page, JUNE);
      return { faults, memo: memoB };
    },
  },
];

async function showTheSameSearchElsewhere(page: Page, faults: Faults, memo: string): Promise<void> {
  await faults.set({});
  const elsewhere = await page.context().newPage();
  await elsewhere.goto(page.url());
  await expect(entrySearchForm(elsewhere)).toBeVisible();
  await expect(resultFor(elsewhere, memo)).toBeVisible();
  await elsewhere.close();
}

for (const visit of VISITS) {
  test(`keeps the Results in their Skeleton while the search form is held on ${visit.name}, and shows both once it is released`, async ({ page }) => {
    const { faults, memo } = await visit.open(page, { 'entry-search.form': 'hold' });
    await expect(entrySearchForm(page)).toHaveCount(0);
    await showTheSameSearchElsewhere(page, faults, memo);

    await expect(busySections(page)).toHaveCount(2);
    for (const section of await busySections(page).all()) {
      await expect(skeletonBlocks(section).first()).toBeVisible();
    }
    await expect(resultFor(page, memo)).toBeHidden();
    await expectNoMatchCount(page);

    await faults.release('entry-search.form');

    await expect(entrySearchForm(page)).toBeVisible();
    await expect(resultFor(page, memo)).toBeVisible();
    await expect(busySections(page)).toHaveCount(0);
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
