import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  followSidebarLink,
  goBackTo,
  hideLine,
  JUNE_PERIOD,
  JUNE_STATEMENT,
  LIVING_EXPENSES,
  MAY_PERIOD,
  statementExpenses,
  TREND_CHOICES,
} from './display-choices';
import { expectPeriod, showStatement } from './income-statement';
import { collapseGroup, groupControl } from './report-tables';
import { answeredServerAction, ENTRIES_PATH, holdServerActions } from './routes';
import { signIn } from './session';

test('collapses an Account group on the first period of the Income statement, without another navigation, once a collapse made on a second period is answered after going back', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(JUNE_STATEMENT);
  const control = groupControl(statementExpenses(page), LIVING_EXPENSES);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  await showStatement(page, ...MAY_PERIOD);
  await expectPeriod(page, ...MAY_PERIOD);
  const saving = await holdServerActions(page, new URL(page.url()).pathname);

  await collapseGroup(statementExpenses(page), LIVING_EXPENSES);
  await goBackTo(page, JUNE_STATEMENT);
  await expectPeriod(page, ...JUNE_PERIOD);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  const answered = answeredServerAction(page);
  saving.release();
  await answered;

  await expect(control).toHaveAttribute('aria-expanded', 'false');
});

for (const [trend, path, openWithSeriesShown] of TREND_CHOICES) {
  test(`hides a series of ${trend}, without another navigation, once a hide made before leaving by a link is answered after going back`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const series = await openWithSeriesShown(page);
    const saving = await holdServerActions(page, new URL(page.url()).pathname);

    await hideLine(series);
    await followSidebarLink(page, ENTRIES_PATH);
    await goBackTo(page, path);
    await expect(series).toHaveAttribute('aria-pressed', 'true');
    const answered = answeredServerAction(page);
    saving.release();
    await answered;

    await expect(series).toHaveAttribute('aria-pressed', 'false');
  });
}
