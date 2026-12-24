import { expect, test } from '@playwright/test';
import { expectBelow, expectLeftOf } from './account-type-cues';
import { boxOf } from './accounts';
import { budgetTable, JUNE, openPlan, signInForBudget } from './budget';
import { expectOneColumn } from './report-tables';
import { PHONE, WIDE } from './viewport';

const JUST_BELOW_SPLIT = { width: 1279, height: 720 } as const;

const VERY_WIDE = { width: 1920, height: 1080 } as const;

test('sets Expenses left of Revenue with their tops level from 1280px up, and above it below 1280px', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);
  const summary = budgetTable(page, 'Summary');
  const expenses = budgetTable(page, 'Expenses');
  const revenue = budgetTable(page, 'Revenue');

  for (const viewport of [WIDE, VERY_WIDE]) {
    await page.setViewportSize(viewport);

    await expectLeftOf(expenses, revenue, 'table of the plan');
    expect((await boxOf(revenue, 'the Revenue table')).y).toBeCloseTo((await boxOf(expenses, 'the Expenses table')).y, 0);
    await expectBelow(summary, expenses, 'the summary and Expenses');
    await expectBelow(summary, revenue, 'the summary and Revenue');
  }

  for (const viewport of [JUST_BELOW_SPLIT, PHONE]) {
    await page.setViewportSize(viewport);

    await expectOneColumn(expenses, revenue);
  }
});
