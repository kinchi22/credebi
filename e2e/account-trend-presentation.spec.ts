import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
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
  visibleArrows,
} from './account-trend';
import { bottom, boxOf } from './accounts';
import { entrySearchForm, intoCash } from './entries';
import { resultFor, results, searchButton } from './entry-search';
import { spent } from './income-statement';
import { CATALOGUE, chooseLanguageAtSettings, documentLanguage, tabTo } from './language';
import { trendChart, trendTooltip } from './trend';
import { atBothWidths, expectWithinPhone, PHONE } from './viewport';

const DAY = '2026-06-10';

const NEXT_DAY = '2026-06-11';

const ENGLISH_KIND_WORDS = /daily|balance|change|amount/i;

const entries = () => [spent(DAY, `Spend ${randomUUID()}`, '100'), spent(NEXT_DAY, `More ${randomUUID()}`, '200')];

test('is reached by Tab, and the arrow keys move the tooltip from day to day', async ({ page }) => {
  await signInWithEntries(page, entries());
  await openSearched(page, { account: 'Food', from: DAY, to: NEXT_DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '300' });

  await searchButton(page).focus();
  await tabTo(page, trendChart(page));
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

  await trendChart(page).tap();

  await expectTooltip(page, [DAY, '100,000,000']);
  await context.close();
});

test('shows the tooltip to the mouse pointer', async ({ page }) => {
  await signInWithEntries(page, [spent(DAY, `Spend ${randomUUID()}`, '100')]);
  await openSearched(page, { account: 'Food', from: DAY, to: DAY });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await expect(trendTooltip(page)).toHaveCount(0);

  await trendChart(page).hover();

  await expectTooltip(page, [DAY, '100']);
});

test('labels the first and last day of the range on the axis, on a wide screen and on a phone', async ({ page }) => {
  await signInWithEntries(page, [spent('2026-03-15', `Spend ${randomUUID()}`, '100')]);
  const path = await searchPath(page, { account: 'Food', from: '2026-01-01', to: '2026-06-30' });

  await atBothWidths(page, path, async () => {
    await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
    for (const day of ['26.01.01', '26.06.30']) {
      await expect(trendChart(page).getByText(day, { exact: true })).toBeVisible();
    }
  });
});

test('stands between the search form and the results, on a wide screen and on a phone', async ({ page }) => {
  await signInWithEntries(page, [spent(DAY, `Spend ${randomUUID()}`, '100')]);
  const path = await searchPath(page, { account: 'Food', from: DAY, to: DAY });

  await atBothWidths(page, path, async () => {
    await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
    await expect(results(page)).toBeVisible();
    await expect(async () => {
      const form = await boxOf(entrySearchForm(page), 'the search form');
      const panel = await boxOf(trendPanel(page), 'the Account trend');
      const listed = await boxOf(results(page), 'the results');
      expect(panel.y).toBeGreaterThanOrEqual(bottom(form));
      expect(listed.y).toBeGreaterThanOrEqual(bottom(panel));
    }).toPass();
  });
});

for (const { name, language, increase, script } of [
  { name: 'Korean', language: 'ko', increase: CATALOGUE.ko.directions.Increase, script: /[\uac00-\ud7a3]/ },
  { name: 'Japanese', language: 'ja', increase: CATALOGUE.ja.directions.Increase, script: /[\u3040-\u30ff\u4e00-\u9fff]/ },
] as const) {
  test(`shows the trend in ${name}, its heading included`, async ({ page }) => {
    await signInWithEntries(page, [intoCash(DAY, `Seed ${randomUUID()}`, '500')]);
    const path = await searchPath(page, { account: 'Cash', from: DAY, to: DAY });
    await chooseLanguageAtSettings(page, language);

    await page.goto(path);

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(trendChart(page)).toBeVisible();
    await expect(trendSummary(page)).toContainText('500');
    await expect(visibleArrows(page)).toHaveCount(1);
    await expect.poll(() => trendSummary(page).ariaSnapshot()).toContain(increase);
    const panel = page.getByRole('main').getByRole('region').filter({ has: page.getByRole('application') });
    await expect(panel).toHaveAccessibleName(script);
    await expect(panel).not.toHaveAccessibleName(ENGLISH_KIND_WORDS);
    await expect.poll(() => trendSummary(page).ariaSnapshot()).not.toMatch(/increase|balance/i);
    await trendChart(page).focus();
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
