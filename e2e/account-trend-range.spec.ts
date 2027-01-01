import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  AMOUNT_EACH_DAY,
  BALANCE,
  expectDays,
  expectNoTrend,
  expectTooltip,
  expectTrend,
  openSearched,
  RANGE_TOO_LONG,
  signInWithEntries,
  trendPanel,
  trendSummary,
} from './account-trend';
import { entryOn, intoCash } from './entries';
import { resultFor, results } from './entry-search';
import { spent } from './income-statement';
import { accountLink } from './report-tables';
import { ASSETS_AND_LIABILITIES_PATH } from './routes';
import { trendChart } from './trend';

const expectAsksForNarrowerRange = async (page: Page): Promise<void> => {
  await expect(trendPanel(page).getByText(RANGE_TOO_LONG)).toBeVisible();
  await expect(trendChart(page)).toHaveCount(0);
  await expect(trendSummary(page)).toHaveCount(0);
};

test('starts an empty From on the first matching day and ends an empty To on the last, never stretching to today', async ({ page }) => {
  test.slow();
  await signInWithEntries(page, [
    spent('2026-06-10', `First ${randomUUID()}`, '100'),
    spent('2026-06-12', `Last ${randomUUID()}`, '200'),
  ]);
  const days = [
    ['2026-06-10', '100'],
    ['2026-06-11', '0'],
    ['2026-06-12', '200'],
  ] as const;

  for (const range of [
    { from: '', to: '2026-06-12' },
    { from: '2026-06-10', to: '' },
    { from: '', to: '' },
  ]) {
    await openSearched(page, { account: 'Food', ...range });
    await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '300' });
    await expectDays(page, days);
  }
});

test('keeps a given end that no Entry is on', async ({ page }) => {
  await signInWithEntries(page, [spent('2026-06-11', `Only ${randomUUID()}`, '100')]);

  await openSearched(page, { account: 'Food', from: '2026-06-10', to: '2026-06-12' });

  await expectDays(page, [
    ['2026-06-10', '0'],
    ['2026-06-11', '100'],
    ['2026-06-12', '0'],
  ]);
});

const NOTHING_AFTER_FROM = [
  { account: 'Food', heading: AMOUNT_EACH_DAY, summary: { direction: 'up', change: '100' } },
  { account: 'Cash', heading: BALANCE, summary: { direction: 'down', change: '100', balance: '-100' } },
] as const;

for (const { account, heading, summary } of NOTHING_AFTER_FROM) {
  test(`shows no panel for ${account} with To empty and nothing on or after From`, async ({ page }) => {
    await signInWithEntries(page, [spent('2026-05-01', `Before ${randomUUID()}`, '100')]);
    await openSearched(page, { account, from: '2026-05-01', to: '' });
    await expectTrend(page, heading, summary);

    await openSearched(page, { account, from: '2026-06-10', to: '' });

    await expect(results(page)).toContainText(/match/i);
    await expectNoTrend(page);
  });
}

test('draws exactly ten years, and asks for a narrower range one day past it while the results stay', async ({ page }) => {
  const memo = `Old ${randomUUID()}`;
  await signInWithEntries(page, [spent('2010-03-01', memo, '100')]);

  await openSearched(page, { account: 'Food', from: '2010-03-01', to: '2020-02-29' });
  await expectTrend(page, AMOUNT_EACH_DAY, { direction: 'up', change: '100' });
  await trendChart(page).focus();
  await expectTooltip(page, ['2010-03-01', '100']);
  await expect(trendPanel(page).getByText(RANGE_TOO_LONG)).toHaveCount(0);

  await openSearched(page, { account: 'Food', from: '2010-03-01', to: '2020-03-01' });
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectAsksForNarrowerRange(page);
});

test('judges the ten years on the range its empty ends resolve to', async ({ page }) => {
  const memo = `Old ${randomUUID()}`;
  await signInWithEntries(page, [
    spent('2010-03-01', memo, '100'),
    spent('2026-06-10', `Recent ${randomUUID()}`, '200'),
  ]);

  await openSearched(page, { account: 'Food', from: '', to: '' });

  await expect(resultFor(page, memo)).toHaveCount(1);
  await expectAsksForNarrowerRange(page);
});

test('shows no panel and asks for nothing when no Entry matches a range over ten years', async ({ page }) => {
  await signInWithEntries(page, [spent('2000-05-01', `Old ${randomUUID()}`, '100')]);
  await openSearched(page, { account: 'Food', from: '2000-05-01', to: '2020-01-01' });
  await expectAsksForNarrowerRange(page);

  for (const account of ['Salary', 'Cash']) {
    await openSearched(page, { account, from: '2001-01-01', to: '2020-01-01' });
    await expect(results(page)).toContainText(/match/i);
    await expectNoTrend(page);
    await expect(page.getByRole('main').getByText(RANGE_TOO_LONG)).toHaveCount(0);
  }
});

test("draws the chart on an Account's link from Assets and liabilities, ending on the balance that was followed", async ({ page }) => {
  await signInWithEntries(page, [
    entryOn('2026-06-10', `Saved ${randomUUID()}`, 'Cash', 'Salary', '700'),
    intoCash('2026-06-12', `More ${randomUUID()}`, '300'),
  ]);
  await page.goto(`${ASSETS_AND_LIABILITIES_PATH}?date=2026-06-30`);

  await accountLink(page, 'Assets', 'Cash').click();

  await expectTrend(page, BALANCE, { direction: 'up', change: '1,000', balance: '1,000' });
  await expectDays(page, [
    ['2026-06-10', '700'],
    ['2026-06-11', '700'],
    ...Array.from({ length: 19 }, (_, index) => [`2026-06-${String(index + 12)}`, '1,000'] as const),
  ]);
});
