import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  collapseButton,
  expectNoTrend,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
  TREND_FAULT,
  trendPanel,
  trendSummary,
} from './account-trend';
import { awaitingSave, followSidebarLink, goBackTo } from './display-choices';
import { AMOUNT_NAME, amountShown, entryOn, listedEntry, openEditEntry, saveEdit } from './entries';
import { resultFor, results } from './entry-search';
import { earned, spent } from './income-statement';
import { reloadUntilExpanded } from './report-tables';
import { abortServerActions, ENTRIES_PATH, ENTRY_SEARCH_PATH, failedServerAction } from './routes';
import { injectFaults } from './section-faults';
import { busySections, sectionError, tryAgain } from './section-states';
import { freshIdentifier, signIn } from './session';
import { trendChart } from './trend';

const DAY = '2026-06-10';

const RANGE = { from: DAY, to: DAY } as const;

const SUMMARY = { direction: 'up', change: '100' } as const;

async function expectOpen(page: Page): Promise<void> {
  await expect(collapseButton(page, true)).toBeVisible();
  await expectTrend(page, AMOUNT_EACH_DAY, SUMMARY);
}

async function expectFaultBitesOnOpening(page: Page): Promise<void> {
  await collapseButton(page, false).click();
  await expect(sectionError(page)).toHaveCount(1);
  await expect(tryAgain(page)).toHaveCount(1);
}

async function expectCollapsed(page: Page): Promise<void> {
  await expect(trendPanel(page)).toBeVisible();
  await expect(collapseButton(page, false)).toBeVisible();
  await expect(trendChart(page)).toBeHidden();
  await expect(trendSummary(page)).toBeHidden();
}

test('is open at first, and stays collapsed through a reload, for another Account and in a fresh browser signed in as the same User, leaving another User unaffected', async ({
  browser,
}) => {
  test.slow();
  const identifier = freshIdentifier();
  const memo = `Spend ${randomUUID()}`;
  const first = await browser.newContext();
  const page = await first.newPage();
  await signInWithEntries(page, [spent(DAY, memo, '100'), earned(DAY, `Pay ${randomUUID()}`, '100')], identifier);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectOpen(page);

  await collapseButton(page, true).click();
  await expectCollapsed(page);

  await reloadUntilExpanded(page, collapseButton(page, false), false);
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectCollapsed(page);

  await openSearched(page, { account: 'Salary', ...RANGE });
  await expectCollapsed(page);

  const second = await browser.newContext();
  const again = await second.newPage();
  await signIn(again, { identifier });
  await openSearched(again, { account: 'Food', ...RANGE });
  await expectCollapsed(again);

  const third = await browser.newContext();
  const other = await third.newPage();
  await signInWithEntries(other, [spent(DAY, `Own ${randomUUID()}`, '100')]);
  await openSearched(other, { account: 'Food', ...RANGE });
  await expectOpen(other);

  await collapseButton(again, false).click();
  await expectOpen(again);

  await first.close();
  await second.close();
  await third.close();
});

test('reads no daily figures while collapsed, and reads them when opened', async ({ page }) => {
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectOpen(page);
  await collapseButton(page, true).click();
  await reloadUntilExpanded(page, collapseButton(page, false), false);
  const faults = await injectFaults(page, { [TREND_FAULT]: 'fail' });

  await page.goto(await searchPath(page, { account: 'Food', ...RANGE }));
  await expect(resultFor(page, memo)).toHaveCount(1);
  await page.waitForLoadState('networkidle');
  await expectCollapsed(page);
  await expect(sectionError(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);

  await expectFaultBitesOnOpening(page);
  await faults.set({});
  await tryAgain(page).click();
  await expectOpen(page);
});

test('reads no daily figures after an Entry changes while collapsed, and shows the change once opened', async ({ page }) => {
  test.slow();
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectOpen(page);
  await collapseButton(page, true).click();
  await expectCollapsed(page);
  await reloadUntilExpanded(page, collapseButton(page, false), false);
  const faults = await injectFaults(page, { [TREND_FAULT]: 'fail' });

  const dialog = await openEditEntry(listedEntry(page, memo));
  await dialog.getByLabel(AMOUNT_NAME).fill('150');
  await saveEdit(dialog);

  await expect(listedEntry(page, memo)).toContainText(amountShown('150'));
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
  await expectCollapsed(page);
  await expect(sectionError(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);

  await expectFaultBitesOnOpening(page);
  await faults.set({});
  await tryAgain(page).click();
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '150' });
});

test('shows the panel as last left after going back', async ({ page }) => {
  await signInWithEntries(page, [spent(DAY, `Spend ${randomUUID()}`, '100')]);
  const path = await searchPath(page, { account: 'Food', ...RANGE });
  await page.goto(path);
  await expectOpen(page);

  await awaitingSave(page, () => collapseButton(page, true).click());
  await expectCollapsed(page);
  await followSidebarLink(page, ENTRIES_PATH);
  await goBackTo(page, path);

  await expectCollapsed(page);
});

test('keeps the panel collapsed when saving the choice fails, showing no error, and open again after a reload', async ({ page }) => {
  await signInWithEntries(page, [spent(DAY, `Spend ${randomUUID()}`, '100')]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectOpen(page);
  await abortServerActions(page, ENTRY_SEARCH_PATH);
  const failedSave = failedServerAction(page);

  await collapseButton(page, true).click();
  await failedSave;

  await expectCollapsed(page);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);

  await page.unrouteAll({ behavior: 'wait' });
  await page.reload();
  await expectOpen(page);
});

test('shows no collapsed panel for a search with no matching Entry, for an expense or revenue Account or a carried balance', async ({ page }) => {
  await signInWithEntries(page, [
    spent(DAY, `Spend ${randomUUID()}`, '100'),
    entryOn('2026-05-01', `Before ${randomUUID()}`, 'Bank deposits', 'Opening balance equity', '900'),
  ]);
  await openSearched(page, { account: 'Food', ...RANGE });
  await expectOpen(page);
  await awaitingSave(page, () => collapseButton(page, true).click());
  await expectCollapsed(page);

  for (const account of ['Salary', 'Bank deposits']) {
    await openSearched(page, { account, ...RANGE });
    await expect(results(page)).toContainText(/match/i);
    await expectNoTrend(page);
  }

  await openSearched(page, { account: 'Food', ...RANGE });
  await expectCollapsed(page);
});
