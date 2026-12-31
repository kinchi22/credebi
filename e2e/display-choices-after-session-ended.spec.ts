import { errors, expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  awaitingSave,
  COLLAPSIBLE_REPORTS,
  hideLine,
  TREND_CHOICES,
} from './display-choices';
import { signOutInAnotherTab } from './language';
import { collapseGroup, groupControl } from './report-tables';
import { SIGN_IN_URL } from './routes';
import { freshIdentifier, signIn } from './session';

const TIME_FOR_A_REDIRECT_MS = 3000;

async function toggleSignedOutAndExpectNoRedirect(page: Page, toggle: () => Promise<void>): Promise<void> {
  await signOutInAnotherTab(page);
  await awaitingSave(page, toggle);
  await expect(
    page.waitForURL(SIGN_IN_URL, { timeout: TIME_FOR_A_REDIRECT_MS }),
    'the page is not sent to sign-in',
  ).rejects.toThrow(errors.TimeoutError);
}

async function expectStayedWithNoError(page: Page, path: string): Promise<void> {
  await expect(page).toHaveURL(path);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
}

for (const [report, path, table, group] of COLLAPSIBLE_REPORTS) {
  test(`keeps an Account group of ${report} collapsed where it is, showing no error, when the server refuses to keep it, and shows it expanded after signing in again`, async ({ page }) => {
    const identifier = freshIdentifier();
    await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
    await page.goto(path);
    const control = groupControl(table(page), group);
    await expect(control).toHaveAttribute('aria-expanded', 'true');

    await toggleSignedOutAndExpectNoRedirect(page, () => collapseGroup(table(page), group));

    await expectStayedWithNoError(page, path);
    await expect(control).toHaveAttribute('aria-expanded', 'false');

    await signIn(page, { identifier });
    await page.goto(path);
    await expect(control).toHaveAttribute('aria-expanded', 'true');
  });
}

for (const [trend, path, openWithSeriesShown] of TREND_CHOICES) {
  test(`keeps a series of ${trend} hidden where it is, showing no error, when the server refuses to keep it, and shows it again after signing in again`, async ({ page }) => {
    const identifier = freshIdentifier();
    await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
    const series = await openWithSeriesShown(page);

    await toggleSignedOutAndExpectNoRedirect(page, () => hideLine(series));

    await expectStayedWithNoError(page, path);
    await expect(series).toHaveAttribute('aria-pressed', 'false');

    await signIn(page, { identifier });
    await page.goto(path);
    await expect(series).toHaveAttribute('aria-pressed', 'true');
  });
}
