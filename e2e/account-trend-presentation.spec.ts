import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  accountTrendChart,
  AMOUNT_EACH_DAY,
  BALANCE,
  expectNoTrend,
  expectTooltip,
  expectTrend,
  openSearched,
  searchPath,
  signInWithEntries,
  trendPanel,
  trendSummary,
} from './account-trend';
import { intoCash } from './entries';
import { resultFor, results, searchButton } from './entry-search';
import { spent } from './income-statement';
import { CATALOGUE, chooseLanguageAtSettings, documentLanguage, tabTo } from './language';
import { expectWithinPhone, PHONE } from './viewport';

const DAY = '2026-06-10';

const NEXT_DAY = '2026-06-11';

const entries = () => [spent(DAY, `Spend ${randomUUID()}`, '100'), spent(NEXT_DAY, `More ${randomUUID()}`, '200')];

test('is reached by Tab, and the arrow keys move the tooltip from day to day', async ({ page }) => {
  await signInWithEntries(page, entries());
  await openSearched(page, { account: 'Food', from: DAY, to: NEXT_DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '300' });

  await searchButton(page).focus();
  await tabTo(page, accountTrendChart(page));
  await expectTooltip(page, [DAY, '100']);
  await page.keyboard.press('ArrowRight');
  await expectTooltip(page, [NEXT_DAY, '200']);
  await page.keyboard.press('ArrowLeft');
  await expectTooltip(page, [DAY, '100']);
});

test('shows the tooltip to a touch, with no horizontal scroll at 390px', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true });
  const page = await context.newPage();
  await signInWithEntries(page, [spent(DAY, `Spend ${randomUUID()}`, '100000000')]);
  await openSearched(page, { account: 'Food', from: DAY, to: DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100,000,000' });
  await expectWithinPhone(page, trendPanel(page));

  await accountTrendChart(page).tap();

  await expectTooltip(page, [DAY, '100,000,000']);
  await context.close();
});

for (const [language, increase] of [
  ['ko', CATALOGUE.ko.directions.Increase],
  ['ja', CATALOGUE.ja.directions.Increase],
] as const) {
  test(`shows the trend in ${language === 'ko' ? 'Korean' : 'Japanese'}`, async ({ page }) => {
    await signInWithEntries(page, [intoCash(DAY, `Seed ${randomUUID()}`, '500')]);
    const path = await searchPath(page, { account: 'Cash', from: DAY, to: DAY });
    await chooseLanguageAtSettings(page, language);

    await page.goto(path);

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(accountTrendChart(page)).toBeVisible();
    await expect(trendSummary(page)).toContainText('500');
    await expect.poll(() => trendSummary(page).ariaSnapshot()).toContain(increase);
    await expect.poll(() => trendSummary(page).ariaSnapshot()).not.toMatch(/increase|balance/i);
    await accountTrendChart(page).focus();
    await expectTooltip(page, [DAY, '500']);
  });
}

test("shows each User only their own figures, and nothing of another's Account", async ({ browser }) => {
  test.slow();
  const run = randomUUID();
  const memo = `Private ${run}`;
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signInWithEntries(ownerPage, [intoCash(DAY, memo, '1111')]);
  const ownerSearch = await searchPath(ownerPage, { account: 'Cash', from: DAY, to: DAY });
  await openSearched(ownerPage, { account: 'Cash', from: DAY, to: DAY });
  await expectTrend(ownerPage, BALANCE, { direction: 'up', change: '1,111', balance: '1,111' });

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signInWithEntries(otherPage, [intoCash(DAY, `Own ${run}`, '222')]);
  await openSearched(otherPage, { account: 'Cash', from: DAY, to: DAY });
  await expectTrend(otherPage, BALANCE, { direction: 'up', change: '222', balance: '222' });

  await otherPage.goto(ownerSearch);
  await expect(results(otherPage).or(otherPage.getByRole('main').getByRole('alert')).first()).toBeVisible();
  await expect(resultFor(otherPage, memo)).toHaveCount(0);
  await expectNoTrend(otherPage);

  await owner.close();
  await other.close();
});
