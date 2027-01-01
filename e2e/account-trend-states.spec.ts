import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  expectDays,
  expectSummary,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
  SUM_TOO_LARGE,
  TREND_FAULT,
  trendPanel,
  trendSummary,
} from './account-trend';
import { LARGEST_AMOUNT } from './difference-fill';
import { AMOUNT_NAME, amountShown, deleteListed, listedEntry, openEditEntry, saveEdit } from './entries';
import { resultFor, results } from './entry-search';
import { insertBulkEntries } from './bulk-entries';
import { loadNextResults, SEARCH_BULK_SIZE, SEARCH_PAGE_SIZE } from './entry-search-pages';
import { bulkEdit, changeDay, openBulkEdit, saveButton } from './edit-selected-entries';
import { ENTRY_SEARCH } from './entry-surfaces';
import { spent } from './income-statement';
import { injectFaults } from './section-faults';
import { sectionError, tryAgain, visibleBusySections } from './section-states';
import { confirmBulkDelete, headingOf, selectByMemo, twoLineOf } from './select-entries';
import { BOOKS_OPEN, signIn } from './session';
import { trendChart } from './trend';

const DAY = '2026-06-10';

const NEXT_DAY = '2026-06-11';

const OUTSIDE_DAY = '2026-06-20';

test('shows the results while the chart loads', async ({ page }) => {
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  const path = await searchPath(page, { account: 'Food', from: DAY, to: DAY });
  await page.goto('/entries');
  const faults = await injectFaults(page, { [TREND_FAULT]: 'hold' });

  await page.goto(path, { waitUntil: 'commit' });

  await expect(resultFor(page, memo)).toHaveCount(1);
  await expect(visibleBusySections(page)).toHaveCount(1);
  await expect(trendChart(page)).toHaveCount(0);

  await faults.release(TREND_FAULT);
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
});

test('keeps the results when the chart fails, and draws it after Try again', async ({ page }) => {
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  const path = await searchPath(page, { account: 'Food', from: DAY, to: DAY });
  await page.goto('/entries');
  const faults = await injectFaults(page, { [TREND_FAULT]: 'fail' });

  await page.goto(path);

  await expect(resultFor(page, memo)).toHaveCount(1);
  await expect(sectionError(page)).toHaveCount(1);
  await expect(tryAgain(page)).toHaveCount(1);
  await expect(trendChart(page)).toHaveCount(0);

  await faults.set({});
  await tryAgain(page).click();

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await expect(sectionError(page)).toHaveCount(0);
});

test('explains a sum past what an amount can hold, with no Try again, and keeps the results', async ({ page }) => {
  const memo = `Largest ${randomUUID()}`;
  await signInWithEntries(page, [
    spent(DAY, memo, LARGEST_AMOUNT),
    spent(NEXT_DAY, `Largest again ${randomUUID()}`, LARGEST_AMOUNT),
  ]);

  await openSearched(page, { account: 'Food', from: DAY, to: NEXT_DAY });

  await expect(resultFor(page, memo)).toHaveCount(1);
  await expect(trendPanel(page).getByText(SUM_TOO_LARGE)).toBeVisible();
  await expect(tryAgain(page)).toHaveCount(0);
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendSummary(page)).toHaveCount(0);
});

test('counts every match beyond the Search result limit, the same before and after loading another page', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await insertBulkEntries(page, SEARCH_BULK_SIZE, SEARCH_BULK_SIZE / 2);
  const figures = { direction: 'up', change: '1,212,000' } as const;
  const days = [
    ['2026-01-01', '606,000'],
    ['2026-01-02', '606,000'],
  ] as const;
  await openSearched(page, { account: 'Food', from: '2026-01-01', to: '2026-01-02' });
  await expectTrend(page, AMOUNT_EACH_DAY, figures);
  await expectDays(page, days);

  await loadNextResults(page, SEARCH_PAGE_SIZE, 2 * SEARCH_PAGE_SIZE);

  await expect(results(page)).toBeVisible();
  await expectSummary(page, figures);
  await expectDays(page, days);
});

test('follows an edit and a delete made in the results', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const edited = `Edited ${run}`;
  const deleted = `Deleted ${run}`;
  await signInWithEntries(page, [spent(DAY, edited, '100'), spent(DAY, deleted, '200')]);
  await openSearched(page, { account: 'Food', from: DAY, to: DAY });
  await expectSummary(page, { direction: 'up', change: '300' });

  const dialog = await openEditEntry(listedEntry(page, edited));
  await dialog.getByLabel(AMOUNT_NAME).fill('150');
  await saveEdit(dialog);
  await expectSummary(page, { direction: 'up', change: '350' });
  await expectDays(page, [[DAY, '350']]);

  await deleteListed(listedEntry(page, deleted));
  await expectSummary(page, { direction: 'up', change: '150' });
  await expectDays(page, [[DAY, '150']]);
});

test('replaces the chart with its Section error when the reread after an edit fails, and Try again draws the edited figures', async ({ page }) => {
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  await openSearched(page, { account: 'Food', from: DAY, to: DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  const faults = await injectFaults(page, { [TREND_FAULT]: 'fail' });

  const dialog = await openEditEntry(listedEntry(page, memo));
  await dialog.getByLabel(AMOUNT_NAME).fill('150');
  await saveEdit(dialog);

  await expect(listedEntry(page, memo).getByTestId('entry-total')).toContainText(amountShown('150'));
  await expect(sectionError(page)).toContainText('Account trend');
  await expect(tryAgain(page)).toHaveCount(1);
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendSummary(page)).toHaveCount(0);

  await faults.set({});
  await tryAgain(page).click();

  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '150' });
  await expectDays(page, [[DAY, '150']]);
  await expect(sectionError(page)).toHaveCount(0);
});

test('follows a bulk change and a bulk delete made in the results', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const headings = ['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((label) => ({ ...headingOf(run, label), day: DAY }));
  await signInWithEntries(
    page,
    headings.map((heading, index) => twoLineOf(heading, 'Food', 'Cash', String((index + 1) * 100))),
  );
  await openSearched(page, { account: 'Food', from: DAY, to: NEXT_DAY });
  await expectSummary(page, { direction: 'up', change: '1,500' });

  await selectByMemo(page, ENTRY_SEARCH, headings.slice(0, 2));
  await expect(bulkEdit(page, 2)).toBeVisible();
  const dialog = await openBulkEdit(page, 2);
  await changeDay(dialog, OUTSIDE_DAY);
  await saveButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expectSummary(page, { direction: 'up', change: '1,200' });
  await expectDays(page, [
    [DAY, '1,200'],
    [NEXT_DAY, '0'],
  ]);

  await selectByMemo(page, ENTRY_SEARCH, headings.slice(2, 4));
  await confirmBulkDelete(page, 2);
  await expectSummary(page, { direction: 'up', change: '500' });
  await expectDays(page, [
    [DAY, '500'],
    [NEXT_DAY, '0'],
  ]);
});
