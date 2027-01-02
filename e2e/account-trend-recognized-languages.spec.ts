import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectTooltip, searchPath, signInWithEntries, trendSummary, visibleArrows } from './account-trend';
import { entryOn } from './entries';
import { earned, spent } from './income-statement';
import { CATALOGUE, chooseLanguageAtSettings, documentLanguage } from './language';
import { trendChart, trendTooltip } from './trend';

const DAY = '2026-06-10';

const CASES = [
  {
    name: 'Korean',
    language: 'ko',
    account: 'Salary',
    type: 'Revenue',
    script: /[\uac00-\ud7a3]/,
    entries: () => [earned(DAY, `Pay ${randomUUID()}`, '3000')],
    total: '3,000',
  },
  {
    name: 'Japanese',
    language: 'ja',
    account: 'Food',
    type: 'Expenses',
    script: /[\u3040-\u30ff\u4e00-\u9fff]/,
    entries: () => [
      spent(DAY, `Spend ${randomUUID()}`, '100'),
      entryOn(DAY, `Refund ${randomUUID()}`, 'Cash', 'Food', '700'),
    ],
    total: '-600',
  },
] as const;

for (const { name, language, account, type, script, entries, total } of CASES) {
  test(`shows the ${type === 'Revenue' ? 'revenue' : 'expense'} trend in ${name}, with its signed total and no arrow`, async ({ page }) => {
    const { types } = CATALOGUE[language].accounts;
    const { Increase, Decrease } = CATALOGUE[language].directions;
    await signInWithEntries(page, entries());
    const path = await searchPath(page, { account, from: DAY, to: DAY });
    await chooseLanguageAtSettings(page, language);

    await page.goto(path);

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(trendChart(page)).toBeVisible();
    const panel = page.getByRole('main').getByRole('region').filter({ has: page.getByRole('application') });
    await expect(panel).toHaveAccessibleName(script);
    await expect(panel).toHaveAccessibleName(new RegExp(types[type]));
    const summary = trendSummary(page);
    await expect(summary).toContainText(types[type]);
    await expect(summary).toContainText(new RegExp(`(?<![\\d,])${total}(?![\\d,])`));
    await expect(visibleArrows(page)).toHaveCount(0);
    await expect.poll(() => summary.ariaSnapshot()).not.toMatch(new RegExp(`${Increase}|${Decrease}|increase|decrease`, 'i'));
    await trendChart(page).focus();
    await expectTooltip(page, [DAY, total]);
    await expect(trendTooltip(page)).toContainText(types[type]);
  });
}
