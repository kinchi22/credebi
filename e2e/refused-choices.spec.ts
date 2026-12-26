import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { reportTable } from './assets-and-liabilities';
import { legendItem, trendRangePath } from './assets-and-liabilities-trend';
import { budgetPath, budgetTable, IN_JUNE, JULY, JUNE } from './budget';
import { intoCash, postEntries } from './entries';
import { statementTable } from './income-statement';
import { signOutInAnotherTab } from './language';
import { collapseGroup, groupControl } from './report-tables';
import {
  answeredServerAction,
  ASSETS_AND_LIABILITIES_PATH,
  INCOME_STATEMENT_PATH,
  rangePath,
  SIGN_IN_URL,
} from './routes';
import { freshIdentifier, signIn } from './session';

const JUNE_END = `${JUNE}-30`;

const TIME_FOR_A_REDIRECT_MS = 3000;

async function toggleRefused(page: Page, toggle: () => Promise<void>): Promise<void> {
  await signOutInAnotherTab(page);
  const answered = answeredServerAction(page);
  await toggle();
  await answered;
  await expect(
    page.waitForURL(SIGN_IN_URL, { timeout: TIME_FOR_A_REDIRECT_MS }),
    'the page is not sent to sign-in',
  ).rejects.toThrow();
}

async function expectStayedWithNoError(page: Page, path: string): Promise<void> {
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
}

const statementExpenses = (page: Page): Locator => statementTable(page, 'Expenses');

const budgetExpenses = (page: Page): Locator => budgetTable(page, 'Expenses');

const assets = (page: Page): Locator => reportTable(page, 'Assets');

for (const [report, path, table, group] of [
  ['the Income statement', rangePath(INCOME_STATEMENT_PATH, `${JUNE}-01`, JUNE_END), statementExpenses, 'Living expenses'],
  ['Assets and liabilities', `${ASSETS_AND_LIABILITIES_PATH}?date=${JUNE_END}`, assets, 'Cash and deposits'],
  ['the Budget page', budgetPath(JUNE), budgetExpenses, 'Living expenses'],
] as const) {
  test(`keeps an Account group of ${report} collapsed where it is, showing no error, when the server refuses to keep it, and shows it expanded after signing in again`, async ({ page }) => {
    const identifier = freshIdentifier();
    await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
    await page.goto(path);
    const control = groupControl(table(page), group);
    await expect(control).toHaveAttribute('aria-expanded', 'true');

    await toggleRefused(page, () => collapseGroup(table(page), group));

    await expectStayedWithNoError(page, path);
    await expect(control).toHaveAttribute('aria-expanded', 'false');

    await signIn(page, { identifier });
    await page.goto(path);
    await expect(control).toHaveAttribute('aria-expanded', 'true');
  });
}

test('keeps a line of the Assets and liabilities trend hidden where it is, showing no error, when the server refuses to keep it, and shows it again after signing in again', async ({ page }) => {
  const trend = trendRangePath(JUNE, JULY);
  const identifier = freshIdentifier();
  await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [intoCash(IN_JUNE, `Paid in ${randomUUID()}`, '1000')]);
  await page.goto(trend);
  const netWorth = legendItem(page, 'Net worth');
  await expect(netWorth).toHaveAttribute('aria-pressed', 'true');

  await toggleRefused(page, async () => {
    await netWorth.click();
    await expect(netWorth).toHaveAttribute('aria-pressed', 'false');
  });

  await expectStayedWithNoError(page, trend);
  await expect(netWorth).toHaveAttribute('aria-pressed', 'false');

  await signIn(page, { identifier });
  await page.goto(trend);
  await expect(netWorth).toHaveAttribute('aria-pressed', 'true');
});
