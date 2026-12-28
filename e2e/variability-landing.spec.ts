import { expect, test, type Locator, type Page } from '@playwright/test';
import { WIDE } from './viewport';

const preview = (page: Page): Locator =>
  page.locator('[inert]').filter({ hasText: 'Net income' }).filter({ visible: true });

const named = (page: Page, name: RegExp): Locator => page.locator('th').filter({ hasText: name });

const tableWith = (page: Page, name: RegExp): Locator =>
  preview(page).locator('table').filter({ has: named(page, name) });

async function expectFigures(page: Page, table: Locator, name: RegExp, figures: readonly string[]): Promise<void> {
  const row = table.locator('tr').filter({ has: named(page, name) });
  await expect(row, String(name)).toHaveCount(1);
  await expect(row.locator('td').filter({ hasText: /[\d%]/ }), String(name)).toHaveText([...figures]);
}

test('shows the split of a believable sample on the Income statement preview, its totals unchanged', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto('/');
  const expenses = tableWith(page, /^Fixed expenses$/);
  const revenue = tableWith(page, /^Fixed revenue$/);

  await expectFigures(page, expenses, /^Rent\s*Fixed$/, ['450,000', '44.8%']);
  await expectFigures(page, expenses, /^Other living expenses$/, ['73,000', '7.3%']);
  await expectFigures(page, expenses, /^Total expenses$/, ['1,003,800']);
  await expectFigures(page, expenses, /^Fixed expenses$/, ['450,000', '44.8%']);
  await expectFigures(page, expenses, /^Variable expenses$/, ['553,800', '55.2%']);
  await expectFigures(page, revenue, /^Salary\s*Fixed$/, ['3,200,000', '100.0%']);
  await expectFigures(page, revenue, /^Total revenue$/, ['3,200,000']);
  await expectFigures(page, revenue, /^Fixed revenue$/, ['3,200,000', '100.0%']);
  await expectFigures(page, revenue, /^Variable revenue$/, ['0', '0.0%']);
  await expectFigures(page, tableWith(page, /^Net income$/), /^Net income$/, ['2,196,200']);
});
