import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addAccount, BOOKS_OPEN } from './accounts';
import { colourOf } from './colour';
import { fixToday } from './date-presets';
import { LARGEST_AMOUNT } from './difference-fill';
import { added, deleteListed, entryOn, listedEntry, openEditEntry, postEntries, saveEdit } from './entries';
import { earned, showStatement, spent } from './income-statement';
import {
  chooseUnit,
  expectNothingInRange,
  expectPeriods,
  expectRange,
  expectRefused,
  expectStatementTotals,
  expectTooltip,
  followPeriod,
  incomeTrendPath,
  monthPeriods,
  period,
  periodCells,
  revenueOnly,
  trendChart,
  trendTable,
  type Amounts,
} from './income-statement-trend';
import { tabTo } from './language';
import { INCOME_STATEMENT_PATH, INCOME_STATEMENT_TREND_PATH as TREND, rangePath } from './routes';
import { signIn } from './session';

const IN_JUNE = '2026-06-15';

async function openRange(page: Page, from: string, to: string, unit?: 'quarter' | 'year'): Promise<void> {
  await page.goto(incomeTrendPath(from, to, unit));
}

async function expectSameTotalsOnStatement(page: Page, from: string, to: string, totals: Amounts): Promise<void> {
  await page.goto(rangePath(INCOME_STATEMENT_PATH, from, to));
  await expectStatementTotals(page, totals);
}

test('gives one total for a range in months, quarters and years, naming the months a cut quarter or year counted, and counts nothing outside the range', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2025-01-31', `Before the range ${run}`, '9000'),
    earned('2025-02-01', `First day ${run}`, '1000'),
    spent('2025-03-31', `Quarter end ${run}`, '300'),
    earned('2025-12-15', `December ${run}`, '2000'),
    spent('2026-01-10', `January ${run}`, '500'),
    earned('2026-07-15', `July ${run}`, '4000'),
    spent('2026-08-31', `Last day ${run}`, '700'),
    earned('2026-09-01', `After the range ${run}`, '9000'),
  ]);
  const total: Amounts = ['7,000', '1,500', '5,500'];

  await openRange(page, '2025-02', '2026-08');
  await expectPeriods(
    page,
    total,
    monthPeriods('2025-02', 19, {
      '2025-02': revenueOnly('1,000'),
      '2025-03': ['0', '300', '-300'],
      '2025-12': revenueOnly('2,000'),
      '2026-01': ['0', '500', '-500'],
      '2026-07': revenueOnly('4,000'),
      '2026-08': ['0', '700', '-700'],
    }),
  );

  await chooseUnit(page, 'quarter');
  const firstQuarter = period('Q1 2025 (Feb to Mar)', ['1,000', '300', '700']);
  const lastQuarter = period('Q3 2026 (Jul to Aug)', ['4,000', '700', '3,300']);
  await expectPeriods(page, total, [
    firstQuarter,
    period('Q2 2025'),
    period('Q3 2025'),
    period('Q4 2025', revenueOnly('2,000')),
    period('Q1 2026', ['0', '500', '-500']),
    period('Q2 2026'),
    lastQuarter,
  ]);
  await tabTo(page, trendChart(page));
  await expectTooltip(page, firstQuarter);
  for (let press = 0; press < 6; press += 1) await page.keyboard.press('ArrowRight');
  await expectTooltip(page, lastQuarter);

  await chooseUnit(page, 'year');
  await expectPeriods(page, total, [
    period('2025 (Feb to Dec)', ['3,000', '300', '2,700']),
    period('2026 (Jan to Aug)', ['4,000', '1,200', '2,800']),
  ]);
});

test('keeps an empty month between two others at 0', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-05-15', `May ${randomUUID()}`, '1000'),
    spent('2026-07-15', `July ${randomUUID()}`, '400'),
  ]);

  await openRange(page, '2026-05', '2026-07');

  await expectPeriods(page, ['1,000', '400', '600'], [
    period('May 2026', revenueOnly('1,000')),
    period('Jun 2026'),
    period('Jul 2026', ['0', '400', '-400']),
  ]);
});

test("counts an Entry on a period's last day in that period, and one on the next day in the next", async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-03-31', `Last day ${randomUUID()}`, '1000'),
    earned('2026-04-01', `Next day ${randomUUID()}`, '2000'),
  ]);

  await openRange(page, '2026-03', '2026-04');
  await expectPeriods(page, revenueOnly('3,000'), [
    period('Mar 2026', revenueOnly('1,000')),
    period('Apr 2026', revenueOnly('2,000')),
  ]);

  await openRange(page, '2026-01', '2026-06', 'quarter');
  await expectPeriods(page, revenueOnly('3,000'), [
    period('Q1 2026', revenueOnly('1,000')),
    period('Q2 2026', revenueOnly('2,000')),
  ]);
});

test("opens from a whole and a cut period's name the Income statement for the days it counted, with the same three totals, and matches the range's total over the whole range", async ({ page }) => {
  test.slow();
  const run = randomUUID();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-01-31', `Before ${run}`, '9000'),
    earned('2026-02-01', `February ${run}`, '3000'),
    spent('2026-03-31', `March ${run}`, '1000'),
    earned('2026-04-01', `April ${run}`, '5000'),
    spent('2026-06-30', `June ${run}`, '7000'),
  ]);
  const cut = period('Q1 2026 (Feb to Mar)', ['3,000', '1,000', '2,000']);
  const whole = period('Q2 2026', ['5,000', '7,000', '-2,000']);
  const total: Amounts = ['8,000', '8,000', '0'];

  await openRange(page, '2026-02', '2026-06', 'quarter');
  await expectPeriods(page, total, [cut, whole]);
  await expect(trendTable(page).getByRole('link')).toHaveText([cut[0], whole[0]]);

  await followPeriod(page, cut[0], '2026-02-01', '2026-03-31');
  await expectStatementTotals(page, ['3,000', '1,000', '2,000']);
  await page.goBack();
  await expectPeriods(page, total, [cut, whole]);

  await followPeriod(page, whole[0], '2026-04-01', '2026-06-30');
  await expectStatementTotals(page, ['5,000', '7,000', '-2,000']);

  await expectSameTotalsOnStatement(page, '2026-02-01', '2026-06-30', total);
});

test('opens a month to its own last day, a leap February included, and a cut year to the months it counted', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [earned('2028-02-29', `Leap day ${randomUUID()}`, '1000')]);

  await openRange(page, '2028-02', '2028-02');
  await followPeriod(page, 'Feb 2028', '2028-02-01', '2028-02-29');
  await expectStatementTotals(page, revenueOnly('1,000'));

  await openRange(page, '2028-02', '2028-05', 'year');
  await followPeriod(page, '2028 (Feb to May)', '2028-02-01', '2028-05-31');
  await expectStatementTotals(page, revenueOnly('1,000'));
});

test('counts an Account that has since ended in the periods its Entries fall in, as the Income statement does', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Revenue', { name: 'Old job', activeFrom: BOOKS_OPEN, activeUntil: '2026-03-31' });
  await addAccount(page, 'Expenses', { name: 'Old rent', activeFrom: BOOKS_OPEN, activeUntil: '2026-03-31' });
  await postEntries(page, [
    entryOn('2026-03-10', `Old pay ${randomUUID()}`, 'Cash', added('Old job'), '4000'),
    entryOn('2026-03-11', `Old rent ${randomUUID()}`, added('Old rent'), 'Cash', '1500'),
  ]);

  await openRange(page, '2026-03', '2026-04');
  await expectPeriods(page, ['4,000', '1,500', '2,500'], [
    period('Mar 2026', ['4,000', '1,500', '2,500']),
    period('Apr 2026'),
  ]);

  await followPeriod(page, 'Mar 2026', '2026-03-01', '2026-03-31');
  await expectStatementTotals(page, ['4,000', '1,500', '2,500']);
});

test('leaves out a deleted Entry and the Entry a Correction replaced, and counts the replacement, as the Income statement does', async ({ page }) => {
  test.slow();
  const run = randomUUID();
  const deleted = `Deleted ${run}`;
  const corrected = `Corrected ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Paid ${run}`, '10000'),
    spent(IN_JUNE, deleted, '2000'),
    spent(IN_JUNE, corrected, '4000'),
  ]);
  await page.goto('/entries');
  await deleteListed(listedEntry(page, deleted));
  await expect(listedEntry(page, deleted)).toHaveCount(0);
  const dialog = await openEditEntry(listedEntry(page, corrected));
  await dialog.getByLabel('Amount').fill('3000');
  await saveEdit(dialog);

  await openRange(page, '2026-06', '2026-06');

  const june: Amounts = ['10,000', '3,000', '7,000'];
  await expectPeriods(page, june, [period('Jun 2026', june)]);
  await followPeriod(page, 'Jun 2026', '2026-06-01', '2026-06-30');
  await expectStatementTotals(page, june);
});

test('counts the current month whole, with a future-dated Entry, as the Income statement for that month does', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-09-01', `Early ${randomUUID()}`, '1000'),
    earned('2026-09-30', `Ahead ${randomUUID()}`, '2000'),
  ]);
  await fixToday(page, '2026-09-15');

  await page.goto(TREND);

  await expectRange(page, '2025-10', '2026-09');
  await expect(periodCells(page, 'Sep 2026')).toHaveText(['3,000', '0', '3,000']);
  await followPeriod(page, 'Sep 2026', '2026-09-01', '2026-09-30');
  await expectStatementTotals(page, revenueOnly('3,000'));
  await showStatement(page, '2026-09-01', '2026-09-15');
  await expectStatementTotals(page, revenueOnly('1,000'));
});

test('shows a loss, negative expense and negative revenue with a minus sign in their own colour, and a negative tick on the chart axis', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-06-10', `Pay ${randomUUID()}`, '3000'),
    spent('2026-06-11', `Food ${randomUUID()}`, '1000'),
    earned('2026-07-10', `Small pay ${randomUUID()}`, '1000'),
    spent('2026-07-11', `Big spend ${randomUUID()}`, '4000'),
    entryOn('2026-08-10', `Refund ${randomUUID()}`, 'Cash', 'Food', '500'),
    entryOn('2026-09-10', `Pay returned ${randomUUID()}`, 'Salary', 'Cash', '700'),
  ]);

  await openRange(page, '2026-06', '2026-09');

  await expectPeriods(page, ['3,300', '4,500', '-1,200'], [
    period('Jun 2026', ['3,000', '1,000', '2,000']),
    period('Jul 2026', ['1,000', '4,000', '-3,000']),
    period('Aug 2026', ['0', '-500', '500']),
    period('Sep 2026', ['-700', '0', '-700']),
  ]);
  const amountColour = (name: string, column: number, amount: string): Promise<string> =>
    colourOf(periodCells(page, name).nth(column).getByText(amount, { exact: true }));
  const loss = await amountColour('Jul 2026', 2, '-3,000');
  expect(loss).not.toBe(await amountColour('Jun 2026', 2, '2,000'));
  expect(await amountColour('Aug 2026', 1, '-500')).toBe(loss);
  expect(await amountColour('Sep 2026', 0, '-700')).toBe(loss);
  await expect(trendChart(page).getByText(/^-\d/).first()).toBeVisible();
});

test('says the range holds no revenue or expense, in place of the chart, legend and table, when only transfers or Entries outside it are recorded', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openRange(page, '2026-06', '2026-08');
  await expectNothingInRange(page);

  await postEntries(page, [
    entryOn(IN_JUNE, `Transfer ${randomUUID()}`, 'Bank deposits', 'Cash', '1000'),
    entryOn(IN_JUNE, `Opening ${randomUUID()}`, 'Cash', 'Opening balance equity', '2000'),
    earned('2026-05-31', `Before ${randomUUID()}`, '1000'),
    earned('2026-09-01', `After ${randomUUID()}`, '1000'),
  ]);
  await openRange(page, '2026-06', '2026-08');

  await expectRange(page, '2026-06', '2026-08');
  await expectNothingInRange(page);
});

test('draws the report for revenue lines that sum to 0', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Pay ${randomUUID()}`, '1000'),
    entryOn(IN_JUNE, `Pay returned ${randomUUID()}`, 'Salary', 'Cash', '1000'),
  ]);

  await openRange(page, '2026-06', '2026-06');

  await expectPeriods(page, ['0', '0', '0'], [period('Jun 2026')]);
});

test('refuses, with no Try again, a range whose sum is past what an amount can hold, within one month or across months', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2026-05-15', `Largest ${randomUUID()}`, LARGEST_AMOUNT),
    earned(IN_JUNE, `Largest again ${randomUUID()}`, LARGEST_AMOUNT),
  ]);
  const largest = Number(LARGEST_AMOUNT).toLocaleString('en-US');
  await openRange(page, '2026-06', '2026-06');
  await expectPeriods(page, revenueOnly(largest), [period('Jun 2026', revenueOnly(largest))]);

  await openRange(page, '2026-05', '2026-06');
  await expectRefused(page, /\S/);

  await postEntries(page, [earned(IN_JUNE, `One more ${randomUUID()}`, '1')]);
  await openRange(page, '2026-06', '2026-06');
  await expectRefused(page, /\S/);
});

test("counts no other User's Accounts or Entries in a User's trend", async ({ browser }) => {
  test.slow();
  const run = randomUUID();
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await signIn(ownerPage, { accountsStartOn: BOOKS_OPEN });
  await postEntries(ownerPage, [
    earned(IN_JUNE, `Private pay ${run}`, '1111'),
    spent(IN_JUNE, `Private spend ${run}`, '2222'),
  ]);
  await openRange(ownerPage, '2026-06', '2026-06');
  await expectPeriods(ownerPage, ['1,111', '2,222', '-1,111'], [period('Jun 2026', ['1,111', '2,222', '-1,111'])]);

  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await signIn(otherPage, { accountsStartOn: BOOKS_OPEN });
  await openRange(otherPage, '2026-06', '2026-06');
  await expectNothingInRange(otherPage);

  await postEntries(otherPage, [earned(IN_JUNE, `Own pay ${run}`, '500')]);
  await openRange(otherPage, '2026-06', '2026-06');
  await expectPeriods(otherPage, revenueOnly('500'), [period('Jun 2026', revenueOnly('500'))]);

  await owner.close();
  await other.close();
});
