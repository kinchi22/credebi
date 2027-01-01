import { expect, test } from '@playwright/test';
import { budgetPath, signInForBudget } from './budget';
import {
  ACTUALS_COUNTED,
  openWarningTip,
  SHORTENED_LINE,
  SHORTENED_MONTHS,
  spendIn,
  tipStatus,
} from './unbudgeted-months';

test('announces the explanation of a shortened line, and none of the ranges listed after it', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, SHORTENED_MONTHS);
  await page.goto(budgetPath('2025-01', '2025-12'));

  const shown = await openWarningTip(page, SHORTENED_LINE);
  await expect(shown).toContainText('Aug\u2013Oct 2025');

  await expect(tipStatus(page)).toContainText(ACTUALS_COUNTED);
  await expect(tipStatus(page)).not.toContainText('2025');
});
