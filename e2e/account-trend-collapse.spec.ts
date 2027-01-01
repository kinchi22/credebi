import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  accountTrendChart,
  AMOUNT_EACH_DAY,
  collapseButton,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
  TREND_FAULT,
  trendPanel,
  trendSummary,
} from './account-trend';
import { resultFor } from './entry-search';
import { earned, spent } from './income-statement';
import { abortServerActions, ENTRY_SEARCH_PATH, failedServerAction } from './routes';
import { injectFaults } from './section-faults';
import { sectionError, tryAgain } from './section-states';
import { freshIdentifier, signIn } from './session';

const DAY = '2026-06-10';

const RANGE = { from: DAY, to: DAY } as const;

const SUMMARY = { direction: 'up', change: '100' } as const;

async function expectOpen(page: Page): Promise<void> {
  await expect(collapseButton(page, true)).toBeVisible();
  await expectTrend(page, AMOUNT_EACH_DAY, SUMMARY);
}

async function expectCollapsed(page: Page): Promise<void> {
  await expect(trendPanel(page)).toBeVisible();
  await expect(collapseButton(page, false)).toBeVisible();
  await expect(accountTrendChart(page)).toBeHidden();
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

  await expect(async () => {
    await page.reload();
    await expect(collapseButton(page, false)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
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
  await expect(async () => {
    await page.reload();
    await expect(collapseButton(page, false)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  const faults = await injectFaults(page, { [TREND_FAULT]: 'fail' });

  await page.goto(await searchPath(page, { account: 'Food', ...RANGE }));
  await expect(resultFor(page, memo)).toHaveCount(1);
  await page.waitForLoadState('networkidle');
  await expectCollapsed(page);
  await expect(sectionError(page)).toHaveCount(0);
  await expect(tryAgain(page)).toHaveCount(0);

  await faults.set({});
  await collapseButton(page, false).click();
  await expectOpen(page);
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
