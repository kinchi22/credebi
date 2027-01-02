import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  BALANCE,
  collapseButton,
  expectCollapsed,
  expectDays,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
  TREND_FAULT,
  trendSummary,
  type Day,
} from './account-trend';
import { awaitingSave, followSidebarLink, goBackTo } from './display-choices';
import { AMOUNT_NAME, amountShown, intoCash, listedEntry, openEditEntry, saveEdit } from './entries';
import { ENTRIES_PATH, ENTRY_SEARCH_PATH, holdServerActions } from './routes';
import { injectFaults } from './section-faults';
import { sectionError, visibleBusySections } from './section-states';
import { trendChart } from './trend';

const DAY = '2026-06-10';

const NEXT_DAY = '2026-06-11';

const SEARCHED = { account: 'Cash', from: DAY, to: NEXT_DAY } as const;

const SUMMARY = { direction: 'up', change: '300', balance: '300' } as const;

const DAYS: readonly Day[] = [
  [DAY, '100'],
  [NEXT_DAY, '300'],
];

const entries = (memo: string) => [intoCash(DAY, memo, '100'), intoCash(NEXT_DAY, `More ${randomUUID()}`, '200')];

async function expectLoaded(page: Page): Promise<void> {
  await expectTrend(page, BALANCE, SUMMARY);
  await expectDays(page, DAYS);
}

async function collapse(page: Page): Promise<void> {
  await awaitingSave(page, () => collapseButton(page, true).click());
  await expectCollapsed(page);
}

async function reopen(page: Page): Promise<void> {
  await awaitingSave(page, () => collapseButton(page, false).click());
  await expect(collapseButton(page, true)).toBeVisible();
}

async function expectSkeletonInsteadOfFigures(page: Page): Promise<void> {
  await expect(visibleBusySections(page)).toHaveCount(1);
  await expect(trendChart(page)).toBeHidden();
  await expect(trendSummary(page)).toBeHidden();
}

const FIGURES_SHOWN = '__trendFiguresShown';

async function watchShownFigures(page: Page, newFigure: string): Promise<void> {
  await page.evaluate(`(() => {
    const seen = { old: false, new: false };
    window[${JSON.stringify(FIGURES_SHOWN)}] = seen;
    const visible = (selector) => Array.from(document.querySelectorAll(selector)).filter((element) => element.checkVisibility());
    new MutationObserver(() => {
      const charts = visible('main [role="application"]');
      const summaries = visible('main [data-testid="account-trend-summary"]');
      const current = summaries.filter((summary) => (summary.textContent ?? '').includes(${JSON.stringify(newFigure)}));
      if (summaries.length > current.length || (charts.length > 0 && current.length === 0)) seen.old = true;
      else if (charts.length > 0) seen.new = true;
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  })()`);
}

async function expectOnlyNewFiguresShown(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(`window[${JSON.stringify(FIGURES_SHOWN)}]`)).toEqual({ old: false, new: true });
}

test('shows the loaded figures again, without reading them, each time the panel is opened', async ({ page }) => {
  await signInWithEntries(page, entries(`Seed ${randomUUID()}`));
  await openSearched(page, SEARCHED);
  await expectLoaded(page);
  await injectFaults(page, { [TREND_FAULT]: 'fail' });

  for (let time = 0; time < 2; time += 1) {
    await collapse(page);
    await reopen(page);
    await page.waitForLoadState('networkidle');
    await expectLoaded(page);
    await expect(sectionError(page)).toHaveCount(0);
  }

  await page.reload();
  await expect(sectionError(page)).toHaveCount(1);
});

test('shows the edited figures, never the old ones, when opened after an Entry was edited while collapsed', async ({ page }) => {
  test.slow();
  const memo = `Seed ${randomUUID()}`;
  await signInWithEntries(page, entries(memo));
  await openSearched(page, SEARCHED);
  await expectLoaded(page);
  await collapse(page);

  const dialog = await openEditEntry(listedEntry(page, memo));
  await dialog.getByLabel(AMOUNT_NAME).fill('150');
  await saveEdit(dialog);
  await expect(listedEntry(page, memo)).toContainText(amountShown('150'));

  const faults = await injectFaults(page, { [TREND_FAULT]: 'hold' });
  const saves = await holdServerActions(page, ENTRY_SEARCH_PATH);
  await watchShownFigures(page, '350');
  await collapseButton(page, false).click();

  await expect(collapseButton(page, true)).toBeVisible();
  await expectSkeletonInsteadOfFigures(page);

  saves.release();
  await expectSkeletonInsteadOfFigures(page);

  await faults.release(TREND_FAULT);

  await expectTrend(page, BALANCE, { direction: 'up', change: '350', balance: '350' });
  await expectDays(page, [
    [DAY, '150'],
    [NEXT_DAY, '350'],
  ]);
  await expectOnlyNewFiguresShown(page);
});

test('shows the panel open after it was collapsed and opened, left and returned to with Back', async ({ page }) => {
  await signInWithEntries(page, entries(`Seed ${randomUUID()}`));
  const path = await searchPath(page, SEARCHED);
  await page.goto(path);
  await expectLoaded(page);

  await collapse(page);
  await reopen(page);
  await expectLoaded(page);
  await followSidebarLink(page, ENTRIES_PATH);
  await goBackTo(page, path);

  await expect(collapseButton(page, true)).toBeVisible();
  await expectLoaded(page);
});
