import { expect, test, type Page } from '@playwright/test';
import { entryForm, listedEntry } from './entries';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRIES_PATH } from './routes';
import { injectFaults, type FaultModes, type Faults } from './section-faults';
import { busySections, sectionError, skeletonBlocks } from './section-states';

const SHOWN = '__entriesListShown';

async function watchListAgainstForm(page: Page, memo: string): Promise<void> {
  await page.addInitScript(`(() => {
    const seen = { withForm: false, withoutForm: false };
    window[${JSON.stringify(SHOWN)}] = seen;
    const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
    const isEntryForm = (form) => document.getElementById(form.getAttribute('aria-labelledby'))?.textContent === 'New entry';
    new MutationObserver(() => {
      const rows = Array.from(document.querySelectorAll('[data-testid="entry"]'));
      if (!rows.some((row) => (row.textContent ?? '').includes(${JSON.stringify(memo)}) && visible(row))) return;
      const forms = Array.from(document.querySelectorAll('form[aria-labelledby]'));
      if (forms.some((form) => isEntryForm(form) && visible(form))) seen.withForm = true;
      else seen.withoutForm = true;
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  })()`);
}

async function expectListOnlyEverShownWithForm(page: Page): Promise<void> {
  expect(await page.evaluate(`window[${JSON.stringify(SHOWN)}]`)).toEqual({ withForm: true, withoutForm: false });
}

async function visitEntries(page: Page, faultModes: FaultModes): Promise<{ readonly faults: Faults; readonly memo: string }> {
  const { memoB } = await signInWithSeededEntries(page);
  await watchListAgainstForm(page, memoB);
  const faults = await injectFaults(page, faultModes);
  await page.goto(ENTRIES_PATH, { waitUntil: 'commit' });
  return { faults, memo: memoB };
}

async function letAnUnfaultedVisitFinishElsewhere(page: Page, faults: Faults, memo: string): Promise<void> {
  await faults.set({});
  const elsewhere = await page.context().newPage();
  await elsewhere.goto(page.url());
  await expect(entryForm(elsewhere)).toBeVisible();
  await expect(listedEntry(elsewhere, memo)).toBeVisible();
  await elsewhere.close();
}

test('keeps the Entries list in its Skeleton while the entry form is held, and shows both once it is released', async ({ page }) => {
  const { faults, memo } = await visitEntries(page, { 'entries.form': 'hold' });
  await letAnUnfaultedVisitFinishElsewhere(page, faults, memo);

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
  await expectListOnlyEverShownWithForm(page);
});

test('never shows the Entries list without the entry form', async ({ page }) => {
  const { memo } = await visitEntries(page, {});

  await expect(listedEntry(page, memo)).toBeVisible();
  await expect(entryForm(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
  await expectListOnlyEverShownWithForm(page);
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
