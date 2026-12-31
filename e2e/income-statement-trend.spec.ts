import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { monthFields, monthLabel, monthsFrom, MOST_MONTHS } from './assets-and-liabilities-trend';
import { AHEAD_OF_THE_SERVER, choosePreset, fixToday, trigger } from './date-presets';
import { entryOn, postEntries } from './entries';
import { earned, spent } from './income-statement';
import {
  chooseUnit,
  expectNothingInRange,
  expectNoReport,
  expectPeriods,
  expectRange,
  expectRefused,
  expectUnit,
  incomeTrendPath,
  legendItem,
  monthPeriods,
  NOTHING,
  period,
  periodCells,
  revenueOnly,
  SERIES,
  showButton,
  showIncomeTrend,
  totalCells,
  trendChart,
  trendForm,
  trendTable,
  trendTooltip,
  unitChoice,
  unitChoices,
  UNITS,
} from './income-statement-trend';
import { chooseLanguageAtSettings, documentLanguage, pageTitle, tabTo } from './language';
import { nextPeriod, previousPeriod } from './period-step';
import {
  abortServerActions,
  ASSETS_AND_LIABILITIES_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH as TREND,
  INCOME_STATEMENT_TREND_WITHOUT_QUERY as TREND_WITHOUT_QUERY,
  queryOf,
  SIGN_IN_URL,
  withQuery,
} from './routes';
import { tryAgain } from './section-states';
import { freshIdentifier, signIn, signInForSmoke, submitTestSignIn } from './session';
import { expectSidebarLinks, linkTo, menu, SIGNED_IN_PAGES, sidebar } from './sidebar';
import { LABELS } from './try-again';
import { HANGUL, JAPANESE } from './typed-text';
import { expectWithinPhone, PHONE, WIDE } from './viewport';

const PAGE_NAME = 'Income statement trend';

const TODAY = '2026-09-15';

const IN_JUNE = '2026-06-15';

type Translation = {
  readonly script: RegExp;
  readonly pageName: string;
  readonly series: readonly [revenue: string, expense: string, netIncome: string];
};

const TRANSLATIONS = {
  ko: {
    script: HANGUL,
    pageName: '\uC190\uC775 \uCD94\uC774',
    series: ['\uC218\uC775 \uD569\uACC4', '\uBE44\uC6A9 \uD569\uACC4', '\uC21C\uC774\uC775'],
  },
  ja: {
    script: JAPANESE,
    pageName: '\u640D\u76CA\u306E\u63A8\u79FB',
    series: ['\u53CE\u76CA\u5408\u8A08', '\u8CBB\u7528\u5408\u8A08', '\u7D14\u5229\u76CA'],
  },
} as const satisfies Record<string, Translation>;

const trendLink = (page: Page): Locator => linkTo(sidebar(page), TREND);

async function expectShownRange(page: Page, from: string, to: string): Promise<void> {
  await expect(page).toHaveURL(withQuery(TREND, { from, to }));
  await expectRange(page, from, to);
}

async function signInWithSalary(page: Page, day: string = IN_JUNE, amount = '1000'): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [earned(day, `Paid ${randomUUID()}`, amount)]);
}

test("opens with no range on the twelve months ending with the browser's current month, by month, ahead of the server's, with the URL unchanged", async ({ browser }) => {
  const run = randomUUID();
  const context = await browser.newContext({ timezoneId: AHEAD_OF_THE_SERVER });
  const page = await context.newPage();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned('2025-10-15', `A year before ${run}`, '2000'),
    earned('2026-10-01', `First of the month ${run}`, '1000'),
  ]);

  await page.clock.setFixedTime(new Date('2026-09-30T12:00:00Z'));
  await page.goto(TREND);

  await expect(trendForm(page)).toBeVisible();
  await expectRange(page, '2025-11', '2026-10');
  await expect(unitChoice(page, 'month')).toBeChecked();
  await expectPeriods(page, revenueOnly('1,000'), monthPeriods('2025-11', 12, { '2026-10': revenueOnly('1,000') }));
  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);

  await page.clock.setFixedTime(new Date('2026-09-29T12:00:00Z'));
  await page.goto(TREND);

  await expectRange(page, '2025-10', '2026-09');
  await expectPeriods(page, revenueOnly('2,000'), monthPeriods('2025-10', 12, { '2025-10': revenueOnly('2,000') }));
  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);

  await context.close();
});

test('puts a range chosen with From month, To month and Show into the URL, which a reload and the back button keep', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `June ${randomUUID()}`, '1000'),
    earned('2026-07-15', `July ${randomUUID()}`, '2000'),
  ]);
  const juneToJuly = [period('Jun 2026', revenueOnly('1,000')), period('Jul 2026', revenueOnly('2,000'))];
  const julyToAugust = [period('Jul 2026', revenueOnly('2,000')), period('Aug 2026')];

  await fixToday(page, TODAY);
  await page.goto(TREND);
  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);

  await showIncomeTrend(page, '2026-06', '2026-07');
  await expectShownRange(page, '2026-06', '2026-07');
  await expectPeriods(page, revenueOnly('3,000'), juneToJuly);

  await showIncomeTrend(page, '2026-07', '2026-08');
  await expectShownRange(page, '2026-07', '2026-08');
  await expectPeriods(page, revenueOnly('2,000'), julyToAugust);

  await page.goBack();
  await expectShownRange(page, '2026-06', '2026-07');
  await expectPeriods(page, revenueOnly('3,000'), juneToJuly);

  await page.reload();
  await expectShownRange(page, '2026-06', '2026-07');
  await expectPeriods(page, revenueOnly('3,000'), juneToJuly);
});

test('shows a range of a single month, and a range reaching into future months with the Entries already recorded there', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Now ${randomUUID()}`, '1000'),
    earned('2027-01-15', `Ahead ${randomUUID()}`, '5000'),
  ]);
  await fixToday(page, TODAY);

  await page.goto(incomeTrendPath('2026-06', '2026-06'));
  await expectRange(page, '2026-06', '2026-06');
  await expectPeriods(page, revenueOnly('1,000'), [period('Jun 2026', revenueOnly('1,000'))]);

  await page.goto(incomeTrendPath('2026-12', '2027-01'));
  await expectRange(page, '2026-12', '2027-01');
  await expectPeriods(page, revenueOnly('5,000'), [period('Dec 2026'), period('Jan 2027', revenueOnly('5,000'))]);
});

test('shows every period of a 600-month range, by month and by year', async ({ page }) => {
  test.slow();
  const months = monthsFrom('1980-01', MOST_MONTHS);
  expect(months.at(-1)).toBe('2029-12');
  await signInWithSalary(page);

  await page.goto(incomeTrendPath('1980-01', '2029-12'));

  await expectRange(page, '1980-01', '2029-12');
  await expect(trendChart(page)).toBeVisible();
  await expect(trendTable(page).getByRole('rowheader')).toHaveText([/total/i, ...months.map(monthLabel)]);
  await expect(totalCells(page)).toHaveText(['1,000', '0', '1,000']);
  await expect(periodCells(page, 'Jun 2026')).toHaveText(['1,000', '0', '1,000']);

  await chooseUnit(page, 'year');
  await expect(trendTable(page).getByRole('rowheader')).toHaveText([
    /total/i,
    ...Array.from({ length: 50 }, (_, offset) => String(1980 + offset)),
  ]);
  await expect(periodCells(page, '2026')).toHaveText(['1,000', '0', '1,000']);
});

test('refuses a malformed, empty, repeated, reversed or over-600-month range in the URL, or only one of From and To, explains itself, and shows no report', async ({ page }) => {
  await signInWithSalary(page);
  await page.goto(incomeTrendPath('2026-06', '2026-06'));
  await expectPeriods(page, revenueOnly('1,000'), [period('Jun 2026', revenueOnly('1,000'))]);

  for (const query of [
    'from=2026-6&to=2026-07',
    'from=2026-01&to=2026-13',
    'from=2026-06-01&to=2026-06-30',
    'from=&to=2026-06',
    'from=2026-06&to=',
    'from=2026-06&from=2026-07&to=2026-08',
    'from=2026-06&to=2026-07&to=2026-08',
    'from=2026-07&to=2026-06',
    'from=1980-01&to=2030-01',
    'from=1980-01&to=2030-01&unit=year',
    'from=2026-06',
    'to=2026-06',
  ]) {
    await page.goto(`${TREND}?${query}`);
    await expectRefused(page, /month/i);
  }
});

test('refuses a From month later than its To month chosen with Show, explains itself, and shows no report', async ({ page }) => {
  await signInWithSalary(page);
  await page.goto(incomeTrendPath('2026-06', '2026-07'));
  await expectRange(page, '2026-06', '2026-07');

  await showIncomeTrend(page, '2026-07', '2026-06');

  await expectRefused(page, /month/i);
});

test('refuses an empty, unknown or repeated unit, explains itself, and shows no report', async ({ page }) => {
  await signInWithSalary(page);
  await page.goto(incomeTrendPath('2026-06', '2026-06', 'month'));
  await expectPeriods(page, revenueOnly('1,000'), [period('Jun 2026', revenueOnly('1,000'))]);

  const alert = page.getByRole('main').getByRole('alert');
  await page.goto(incomeTrendPath('2026-07', '2026-06'));
  await expectRefused(page, /month/i);
  const rangeRefusal = (await alert.textContent()) ?? '';

  for (const query of [
    'unit=',
    'unit=week',
    'unit=Month',
    'unit=month&unit=quarter',
    'unit=quarter&unit=quarter',
    'from=2026-06&to=2026-06&unit=',
    'from=2026-06&to=2026-06&unit=day',
    'from=2026-06&to=2026-06&unit=year&unit=year',
  ]) {
    await page.goto(`${TREND}?${query}`);
    await expectRefused(page, /\S/);
    await expect(alert).not.toHaveText(rangeRefusal);
  }
});

test('offers Month, Quarter and Year, shows a unit as soon as it is chosen, and keeps it through reload and back', async ({ page }) => {
  await signInWithSalary(page);
  await page.goto(incomeTrendPath('2026-05', '2026-06'));
  await expect(unitChoices(page)).toHaveCount(UNITS.length);
  await expect(unitChoice(page, 'month')).toBeChecked();
  const byMonth = [period('May 2026'), period('Jun 2026', revenueOnly('1,000'))];
  const byQuarter = [period('Q2 2026 (May to Jun)', revenueOnly('1,000'))];
  await expectPeriods(page, revenueOnly('1,000'), byMonth);
  await expect(page).toHaveURL(incomeTrendPath('2026-05', '2026-06'));

  await chooseUnit(page, 'quarter');
  await expectShownRange(page, '2026-05', '2026-06');
  await expectUnit(page, 'quarter');
  await expectPeriods(page, revenueOnly('1,000'), byQuarter);

  await chooseUnit(page, 'year');
  await expectShownRange(page, '2026-05', '2026-06');
  await expectPeriods(page, revenueOnly('1,000'), [period('2026 (May to Jun)', revenueOnly('1,000'))]);

  await page.goBack();
  await expectUnit(page, 'quarter');
  await expectPeriods(page, revenueOnly('1,000'), byQuarter);

  await page.reload();
  await expectUnit(page, 'quarter');
  await expectPeriods(page, revenueOnly('1,000'), byQuarter);

  await chooseUnit(page, 'month');
  await expectPeriods(page, revenueOnly('1,000'), byMonth);
});

test('puts the shown range and the unit into the URL when a unit is chosen on the default visit', async ({ page }) => {
  await signInWithSalary(page);
  await fixToday(page, TODAY);
  await page.goto(TREND);
  await expectRange(page, '2025-10', '2026-09');

  await chooseUnit(page, 'quarter');

  await expectShownRange(page, '2025-10', '2026-09');
  await expectPeriods(page, revenueOnly('1,000'), [
    period('Q4 2025'),
    period('Q1 2026'),
    period('Q2 2026', revenueOnly('1,000')),
    period('Q3 2026'),
  ]);
});

test('shows the default twelve months in the unit of a URL that names only a unit, leaving the URL unchanged', async ({ page }) => {
  await signInWithSalary(page);
  await fixToday(page, TODAY);

  await page.goto(`${TREND}?unit=quarter`);
  await expectRange(page, '2025-10', '2026-09');
  await expect(unitChoice(page, 'quarter')).toBeChecked();
  await expectPeriods(page, revenueOnly('1,000'), [
    period('Q4 2025'),
    period('Q1 2026'),
    period('Q2 2026', revenueOnly('1,000')),
    period('Q3 2026'),
  ]);
  await expect(page).toHaveURL(`${TREND}?unit=quarter`);

  await page.goto(`${TREND}?unit=year`);
  await expectRange(page, '2025-10', '2026-09');
  await expectPeriods(page, revenueOnly('1,000'), [
    period('2025 (Oct to Dec)'),
    period('2026 (Jan to Sep)', revenueOnly('1,000')),
  ]);
  await expect(page).toHaveURL(`${TREND}?unit=year`);
});

test('keeps the unit through a Date preset, a Period step and Show', async ({ page }) => {
  await signInWithSalary(page);
  await page.setViewportSize(WIDE);
  await fixToday(page, TODAY);
  await page.goto(incomeTrendPath('2026-05', '2026-06', 'quarter'));
  await expectUnit(page, 'quarter');

  await choosePreset(page, 'Year', '2026');
  await expectShownRange(page, '2026-01', '2026-12');
  await expectUnit(page, 'quarter');

  await choosePreset(page, 'Quarter', 'Q2 2026');
  await expectShownRange(page, '2026-04', '2026-06');
  await nextPeriod(page).click();
  await expectShownRange(page, '2026-07', '2026-09');
  await expectUnit(page, 'quarter');
  await previousPeriod(page).click();
  await expectShownRange(page, '2026-04', '2026-06');
  await expectUnit(page, 'quarter');

  await showIncomeTrend(page, '2026-01', '2026-06');
  await expectShownRange(page, '2026-01', '2026-06');
  await expectUnit(page, 'quarter');
  await expectPeriods(page, revenueOnly('1,000'), [period('Q1 2026'), period('Q2 2026', revenueOnly('1,000'))]);
});

test('keeps the range and its Applied preset when the unit changes', async ({ page }) => {
  await signInWithSalary(page);
  await page.setViewportSize(WIDE);
  await fixToday(page, TODAY);
  await page.goto(TREND);

  await choosePreset(page, 'Relative', 'Last 6 months');
  await expectShownRange(page, '2026-04', '2026-09');
  const preset = queryOf(page).get('preset');

  await chooseUnit(page, 'quarter');

  await expectShownRange(page, '2026-04', '2026-09');
  await expect(trigger(page)).toHaveAccessibleName('Last 6 months');
  expect(queryOf(page).get('preset')).toBe(preset);
  await expectPeriods(page, revenueOnly('1,000'), [period('Q2 2026', revenueOnly('1,000')), period('Q3 2026')]);
});

test("shows an error and no report when the browser's read of the default range fails, and shows the report once Show is pressed again", async ({ page }) => {
  await signInWithSalary(page);
  await fixToday(page, TODAY);
  await abortServerActions(page, TREND);

  await page.goto(TREND);

  await expectRange(page, '2025-10', '2026-09');
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await expectNoReport(page);

  await page.unrouteAll({ behavior: 'wait' });
  await showButton(page).click();

  await expectShownRange(page, '2025-10', '2026-09');
  await expectPeriods(page, revenueOnly('1,000'), monthPeriods('2025-10', 12, { '2026-06': revenueOnly('1,000') }));
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('sends a signed-out visitor to sign in, and back to the trend for the range and unit they asked for', async ({ page }) => {
  await page.goto(incomeTrendPath('2026-06', '2026-08', 'quarter'));
  await expect(page).toHaveURL(SIGN_IN_URL);

  await submitTestSignIn(page, freshIdentifier(), BOOKS_OPEN);

  await expectShownRange(page, '2026-06', '2026-08');
  await expectUnit(page, 'quarter');
  await expectNothingInRange(page);
});

test('sends a signed-out visitor who asked for no range to sign in, and back to the trend with no range', async ({ page }) => {
  await page.goto(TREND);
  await expect(page).toHaveURL(withQuery('/sign-in', { returnTo: TREND }));

  await submitTestSignIn(page, freshIdentifier(), BOOKS_OPEN);

  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);
  await expect(trendForm(page)).toBeVisible();
});

test('links to the Income statement trend from the Sidebar of every signed-in page, directly after Income statement', async ({ page }) => {
  await signIn(page);

  for (const path of [...SIGNED_IN_PAGES, INCOME_STATEMENT_PATH, ASSETS_AND_LIABILITIES_PATH, TREND]) {
    await page.goto(path);
    await expectSidebarLinks(page);
  }

  await page.goto('/entries');
  await trendLink(page).click();
  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);
  await expect(trendForm(page)).toBeVisible();
  await expect(trendLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(linkTo(sidebar(page), INCOME_STATEMENT_PATH)).not.toHaveAttribute('aria-current', 'page');
});

test('links to the Income statement trend from the drawer behind Menu at 390px, directly after Income statement', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(PHONE);

  await menu(page).click();
  await expect(trendLink(page)).toBeVisible();
  const names = await sidebar(page).getByRole('link').allTextContents();
  expect(names[names.indexOf('Income statement') + 1]).toBe(PAGE_NAME);
  await trendLink(page).click();

  await expect(page).toHaveURL(TREND_WITHOUT_QUERY);
  await expect(trendForm(page)).toBeVisible();
});

test('names the Income statement trend by exactly one level-1 heading on a wide window and at 390px, and titles it before Credebi', async ({ page }) => {
  await signIn(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(TREND);
    await expect(page.getByRole('heading', { level: 1, name: PAGE_NAME, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
  await expect(page).toHaveTitle(pageTitle(PAGE_NAME));
});

for (const language of ['ko', 'ja'] as const) {
  test(`shows the Income statement trend in ${language} when that is the User's Language: its heading, title, Sidebar link, inputs, units, legend, table, tooltip and refusal`, async ({ page }) => {
    const { script, pageName, series } = TRANSLATIONS[language];
    await signInWithSalary(page);
    await chooseLanguageAtSettings(page, language);
    await page.setViewportSize(WIDE);

    await page.goto(incomeTrendPath('2026-06', '2026-07'));

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(pageName);
    await expect(page).toHaveTitle(pageTitle(pageName));
    await expect(linkTo(page.getByRole('navigation', { name: script }), TREND)).toHaveText(pageName);

    const form = trendForm(page);
    await expect(form).toHaveAccessibleName(script);
    const fields = monthFields(page);
    await expect(fields).toHaveCount(2);
    for (const field of [fields.nth(0), fields.nth(1)]) {
      await expect(field).toHaveAccessibleName(script);
      await expect(field).not.toHaveAccessibleName(/month/i);
    }
    await expect(unitChoices(page)).toHaveCount(UNITS.length);
    for (const choice of await unitChoices(page).all()) {
      await expect(choice).toHaveAccessibleName(script);
    }

    for (const name of series) {
      await expect(legendItem(page, name)).toHaveAttribute('aria-pressed', 'true');
    }
    for (const name of SERIES) {
      await expect(legendItem(page, name)).toHaveCount(0);
    }
    await expect(trendTable(page).getByRole('columnheader')).toHaveText([script, ...series]);

    await tabTo(page, trendChart(page));
    const tooltip = trendTooltip(page);
    for (const name of series) {
      await expect(tooltip).toContainText(name);
    }
    await expect(tooltip).not.toContainText(/Total revenue|Total expenses|Net income/);

    await page.goto(incomeTrendPath('2026-07', '2026-06'));
    const refusal = page.getByRole('main').getByRole('alert');
    await expect(refusal).toHaveText(script);
    await expect(refusal).not.toContainText(/month/i);
    await expect(tryAgain(page, LABELS[language])).toHaveCount(0);
    await expectNoReport(page, form, series);
  });
}

for (const { language, counted, omitted } of [
  { language: 'ko', counted: /2(?:\uC6D4)?(?:\d{4}|\D)*?3\uC6D4/, omitted: /(?<!\d)1\uC6D4/ },
  { language: 'ja', counted: /2(?:\u6708)?(?:\d{4}|\D)*?3\u6708/, omitted: /(?<!\d)1\u6708/ },
] as const) {
  test(`names the months a cut quarter and year counted in ${language}, in the table and the tooltip`, async ({ page }) => {
    await signInWithSalary(page, '2026-02-15');
    await chooseLanguageAtSettings(page, language);

    for (const unit of ['quarter', 'year'] as const) {
      await page.goto(incomeTrendPath('2026-02', '2026-03', unit));

      const names = trendTable(page).getByRole('rowheader');
      await expect(names).toHaveCount(2);
      await expect(names.nth(1)).toContainText(counted);
      await expect(names.nth(1)).not.toContainText(omitted);
      await tabTo(page, trendChart(page));
      await expect(trendTooltip(page)).toContainText(counted);
      await expect(trendTooltip(page)).not.toContainText(omitted);
    }
  });
}

test('fits the form, chart, legend and table within the screen at 390px, with no horizontal scroll', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    earned(IN_JUNE, `Earned ${randomUUID()}`, '123456789'),
    spent('2026-05-15', `Spent ${randomUUID()}`, '987654321'),
    entryOn('2025-01-15', `Old ${randomUUID()}`, 'Food', 'Cash', '1'),
  ]);
  await page.setViewportSize(PHONE);

  for (const unit of UNITS) {
    await page.goto(incomeTrendPath('2023-07', '2026-06', unit));
    await expect(trendChart(page)).toBeVisible();
    await expect(totalCells(page)).toHaveText(['123,456,789', '987,654,322', '-864,197,533']);
    for (const shown of [trendForm(page), trendChart(page), trendTable(page)]) {
      await expectWithinPhone(page, shown);
    }
    for (const name of SERIES) {
      await expectWithinPhone(page, legendItem(page, name));
    }
  }
  await expect(periodCells(page, '2025')).toHaveText([NOTHING[0], '1', '-1']);
});

test('renders the Income statement trend page and its form', { tag: '@smoke' }, async ({ page, context, baseURL }) => {
  await signInForSmoke(page, context, baseURL);
  await page.goto(TREND);

  await expect(trendForm(page)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: PAGE_NAME, exact: true })).toBeVisible();
});
