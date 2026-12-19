import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { dated, expectRefused } from './assets-and-liabilities';
import { results } from './entry-search';
import { periodForm } from './income-statement';
import { reportTables } from './report-tables';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH } from './routes';
import { signIn } from './session';

const RANGES = [
  ['From', 'from=0000-12-31&to=2026-06-30'],
  ['To', 'from=0000-01-01&to=0000-12-31'],
] as const;

for (const [bound, range] of RANGES) {
  test(`refuses a ${bound} in the year 0000 on Entry search opened from the URL, explains itself, and shows no list`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });

    await page.goto(`${ENTRY_SEARCH_PATH}?${range}`);

    await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
    await expect(results(page)).toHaveCount(0);
  });

  test(`refuses a ${bound} in the year 0000 on the Income statement opened from the URL, explains itself, and shows no statement`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });

    await page.goto(`${INCOME_STATEMENT_PATH}?${range}`);

    await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
    await expect(periodForm(page)).toBeVisible();
    await expect(reportTables(page)).toHaveCount(0);
  });
}

test('refuses a date in the year 0000 on Assets and liabilities opened from the URL, explains itself, and shows no report', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });

  await page.goto(dated('0000-12-31'));

  await expectRefused(page);
});
