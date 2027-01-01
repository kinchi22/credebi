import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  collapseButton,
  expectDays,
  expectTrend,
  openSearched,
  signInWithEntries,
} from './account-trend';
import { awaitingSave } from './display-choices';
import { AMOUNT_NAME, amountShown, listedEntry, openEditEntry, saveEdit } from './entries';
import { spent } from './income-statement';
import { reloadUntilExpanded } from './report-tables';
import { abortNextServerAction, ENTRY_SEARCH_PATH, failedServerAction } from './routes';
import { sectionError } from './section-states';
import { trendChart } from './trend';

const DAY = '2026-06-10';

test('draws the chart when saving that it was opened fails, showing no error, and follows an Entry edited afterwards', async ({ page }) => {
  test.slow();
  const memo = `Spend ${randomUUID()}`;
  await signInWithEntries(page, [spent(DAY, memo, '100')]);
  await openSearched(page, { account: 'Food', from: DAY, to: DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await awaitingSave(page, () => collapseButton(page, true).click());
  await reloadUntilExpanded(page, collapseButton(page, false), false);
  await expect(trendChart(page)).toBeHidden();
  await abortNextServerAction(page, ENTRY_SEARCH_PATH);
  const failedSave = failedServerAction(page);

  await collapseButton(page, false).click();
  await failedSave;

  await expect(collapseButton(page, true)).toBeVisible();
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await expect(sectionError(page)).toHaveCount(0);

  const dialog = await openEditEntry(listedEntry(page, memo));
  await dialog.getByLabel(AMOUNT_NAME).fill('150');
  await saveEdit(dialog);

  await expect(listedEntry(page, memo).getByTestId('entry-total')).toContainText(amountShown('150'));
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '150' });
  await expectDays(page, [[DAY, '150']]);
  await expect(collapseButton(page, true)).toBeVisible();
  await expect(sectionError(page)).toHaveCount(0);
});
