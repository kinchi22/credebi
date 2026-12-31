import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { topTick } from './assets-and-liabilities-trend';
import { postEntries } from './entries';
import { earned, spent } from './income-statement';
import {
  expectPeriods,
  expectTooltip,
  fromMonth,
  incomeTrendPath,
  legendItem,
  period,
  revenueOnly,
  SERIES,
  trendChart,
  trendTooltip,
  type Amounts,
  type Period,
  type Series,
} from './income-statement-trend';
import { tabTo } from './language';
import { abortServerActions, failedServerAction, INCOME_STATEMENT_TREND_PATH as TREND } from './routes';
import { freshIdentifier, signIn } from './session';
import { PHONE } from './viewport';

const IN_JUNE = '2026-06-15';

const JUNE_TOTAL: Amounts = revenueOnly('1,000');

const juneAndJuly: readonly Period[] = [period('Jun 2026', JUNE_TOTAL), period('Jul 2026')];

async function postJuneSalary(page: Page): Promise<void> {
  await postEntries(page, [earned(IN_JUNE, `Paid ${randomUUID()}`, '1000')]);
}

async function expectJuneAndJuly(page: Page): Promise<void> {
  await expectPeriods(page, JUNE_TOTAL, juneAndJuly);
}

async function openJuneAndJuly(page: Page): Promise<void> {
  await page.goto(incomeTrendPath('2026-06', '2026-07'));
  await expectJuneAndJuly(page);
}

async function expectShown(page: Page, shown: readonly Series[]): Promise<void> {
  for (const series of SERIES) {
    await expect(legendItem(page, series)).toHaveAttribute('aria-pressed', String(shown.includes(series)));
  }
}

const allBut = (...hidden: readonly Series[]): readonly Series[] => SERIES.filter((series) => !hidden.includes(series));

test('reads every period from the chart by keyboard, its tooltip naming the period and its three amounts', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Pay ${randomUUID()}`, '3000'),
    spent('2026-07-15', `Spend ${randomUUID()}`, '5000'),
  ]);
  await page.goto(incomeTrendPath('2026-06', '2026-08'));
  const june = period('Jun 2026', revenueOnly('3,000'));
  const july = period('Jul 2026', ['0', '5,000', '-5,000']);
  const august = period('Aug 2026');
  await expectPeriods(page, ['3,000', '5,000', '-2,000'], [june, july, august]);
  await expect(trendTooltip(page)).toHaveCount(0);

  await expect(fromMonth(page)).toBeVisible();
  await tabTo(page, trendChart(page));
  await expectTooltip(page, june);

  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, july);
  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, august);
  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, august);

  await page.keyboard.press('ArrowLeft');
  await expectTooltip(page, july);
});

test('shows the tooltip to a touch on the chart', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true });
  const page = await context.newPage();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(page);
  await page.goto(incomeTrendPath('2026-06', '2026-06'));
  const june = period('Jun 2026', JUNE_TOTAL);
  await expectPeriods(page, JUNE_TOTAL, [june]);
  await expect(trendTooltip(page)).toHaveCount(0);

  await trendChart(page).tap();

  await expectTooltip(page, june);
  await context.close();
});

test('shows all three series at first, and hides and shows each from its legend item while the table keeps every amount', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(page);
  await openJuneAndJuly(page);
  await expectShown(page, SERIES);

  for (const series of SERIES) {
    await legendItem(page, series).click();
    await expectShown(page, allBut(series));
    await expectJuneAndJuly(page);

    await legendItem(page, series).click();
    await expectShown(page, SERIES);
  }
});

test('lets every series be hidden, keeping the chart, legend and table in place, and brings one back', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(page);
  await openJuneAndJuly(page);

  for (const series of SERIES) {
    await legendItem(page, series).click();
  }

  await expectShown(page, []);
  for (const series of SERIES) {
    await expect(legendItem(page, series)).toBeVisible();
  }
  await expectJuneAndJuly(page);

  await legendItem(page, 'Net income').click();
  await expectShown(page, ['Net income']);
});

test('refits the y axis to the series shown, so hiding the large bars lowers its top tick', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Large pay ${randomUUID()}`, '100000000'),
    spent(IN_JUNE, `Large spend ${randomUUID()}`, '90000000'),
  ]);
  await page.goto(incomeTrendPath('2026-06', '2026-07'));
  const large: Amounts = ['100,000,000', '90,000,000', '10,000,000'];
  const periods = [period('Jun 2026', large), period('Jul 2026')];
  await expectPeriods(page, large, periods);
  await expect.poll(() => topTick(page)).toBeGreaterThanOrEqual(100_000_000);

  await legendItem(page, 'Total revenue').click();
  await legendItem(page, 'Total expenses').click();

  await expectShown(page, ['Net income']);
  await expect.poll(() => topTick(page)).toBeLessThan(90_000_000);
  await expect.poll(() => topTick(page)).toBeGreaterThanOrEqual(10_000_000);
  await expectPeriods(page, large, periods);
});

test("keeps which series are shown in the User's Chart view, through a reload and in a fresh browser signed in as the same User, and leaves another User's series all shown", async ({ browser }) => {
  test.slow();
  const identifier = freshIdentifier();
  const first = await browser.newContext();
  const page = await first.newPage();
  await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(page);
  await openJuneAndJuly(page);
  await expectShown(page, SERIES);

  await legendItem(page, 'Total expenses').click();
  await expectShown(page, allBut('Total expenses'));

  await expect(async () => {
    await page.reload();
    await expect(legendItem(page, 'Total expenses')).toHaveAttribute('aria-pressed', 'false', { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await expectJuneAndJuly(page);
  await expectShown(page, allBut('Total expenses'));

  const second = await browser.newContext();
  const again = await second.newPage();
  await signIn(again, { identifier });
  await openJuneAndJuly(again);
  await expectShown(again, allBut('Total expenses'));

  const third = await browser.newContext();
  const other = await third.newPage();
  await signIn(other, { accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(other);
  await openJuneAndJuly(other);
  await expectShown(other, SERIES);

  await first.close();
  await second.close();
  await third.close();
});

test('keeps a series as pressed when saving the choice fails, showing no error, and shows it again after a reload', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postJuneSalary(page);
  await openJuneAndJuly(page);
  await abortServerActions(page, TREND);
  const failedSave = failedServerAction(page);

  await legendItem(page, 'Net income').click();
  await failedSave;

  await expectShown(page, allBut('Net income'));
  await expectJuneAndJuly(page);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);

  await page.unrouteAll({ behavior: 'wait' });
  await page.reload();

  await expectJuneAndJuly(page);
  await expectShown(page, SERIES);
});
