import { expect, test, type Page } from '@playwright/test';
import { entryForm, listedEntry, ENTRY_FORM_NAMES } from './entries';
import { expectEntriesOnlyEverShownWithForm, letAnUnfaultedVisitFinishElsewhere, watchEntriesAgainstForm } from './form-arrival';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRIES_PATH } from './routes';
import { injectFaults, type FaultModes, type Faults } from './section-faults';
import { busySections, sectionError, skeletonBlocks } from './section-states';

async function visitEntries(page: Page, faultModes: FaultModes): Promise<{ readonly faults: Faults; readonly memo: string }> {
  const { memoB } = await signInWithSeededEntries(page);
  await watchEntriesAgainstForm(page, ENTRY_FORM_NAMES.en.form, memoB);
  const faults = await injectFaults(page, faultModes);
  await page.goto(ENTRIES_PATH, { waitUntil: 'commit' });
  return { faults, memo: memoB };
}

test('keeps the Entries list in its Skeleton while the entry form is held, and shows both once it is released', async ({ page }) => {
  const { faults, memo } = await visitEntries(page, { 'entries.form': 'hold' });
  await letAnUnfaultedVisitFinishElsewhere(page, faults, [entryForm, (elsewhere) => listedEntry(elsewhere, memo)]);

  await expect(busySections(page)).toHaveCount(2);
  for (const section of await busySections(page).all()) {
    await expect(skeletonBlocks(section).first()).toBeVisible();
  }
  await expect(entryForm(page)).toHaveCount(0);
  await expect(listedEntry(page, memo)).toBeHidden();

  await faults.release('entries.form');

  await expect(entryForm(page)).toBeVisible();
  await expect(listedEntry(page, memo)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
  await expectEntriesOnlyEverShownWithForm(page);
});

test('never shows the Entries list without the entry form', async ({ page }) => {
  const { memo } = await visitEntries(page, {});

  await expect(listedEntry(page, memo)).toBeVisible();
  await expect(entryForm(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
  await expectEntriesOnlyEverShownWithForm(page);
});

test('shows the entry form without waiting for the Entries list', async ({ page }) => {
  const { faults, memo } = await visitEntries(page, { 'entries.list': 'hold' });

  await expect(entryForm(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(1);
  await expect(listedEntry(page, memo)).toHaveCount(0);

  await faults.release('entries.list');

  await expect(listedEntry(page, memo)).toBeVisible();
  await expect(entryForm(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
});

test("shows the Entries list when the entry form's read fails", async ({ page }) => {
  const { memo } = await visitEntries(page, { 'entries.form': 'fail' });

  await expect(sectionError(page)).toHaveCount(1);
  await expect(listedEntry(page, memo)).toBeVisible();
  await expect(entryForm(page)).toHaveCount(0);
  await expect(busySections(page)).toHaveCount(0);
});
