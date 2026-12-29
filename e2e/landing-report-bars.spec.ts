import { expect, test } from '@playwright/test';
import { boxOf } from './accounts';
import { incomeStatementPreview } from './landing';
import { expectBarOverRowWidth, expectBarUnderFigures } from './report-bars';
import { maybeFixedName } from './report-tables';
import { WIDE } from './viewport';

const LARGEST = ['Salary', 'Living expenses'];

test('draws the bars of the Income statement preview under each name and its figures in a 1280px window, its tables narrower than 320px', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto('/');
  const preview = incomeStatementPreview(page);

  for (const label of [...LARGEST, 'Food', 'Net income']) {
    const named = page.locator('th').filter({ hasText: maybeFixedName(label) });
    const row = preview.locator('tr').filter({ has: named });
    await expect(row).toHaveCount(1);
    const table = preview.locator('table').filter({ has: page.locator('tr').filter({ has: named }) });
    expect((await boxOf(table, `the table of ${label}`)).width).toBeLessThan(320);
    const figures = await row.locator('td').filter({ hasText: /\d/ }).all();
    await expectBarUnderFigures(row, [row.locator('th'), ...figures], label);
    if (LARGEST.includes(label)) await expectBarOverRowWidth(row, label);
  }
});
