import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { MOST_MONTHS } from './assets-and-liabilities-trend';
import {
  BUDGET_NOT_SHOWN_PHRASE,
  BUDGET_PERIOD_FORM_NAMES,
  budgetPath,
  budgetTable,
  expectBudgetPeriod,
  expectFigure,
  FROM_MONTH,
  main,
  periodForm,
  planBudget,
  planButton,
  planLinks,
  showBudgetPeriod,
  signInForBudget,
  TO_MONTH,
  BUDGET_COLUMN,
  EXPENSES_TABLE,
  SUMMARY_TABLE,
} from './budget';
import { LARGEST_AMOUNT } from './difference-fill';
import { documentLanguage, signUpAfterChoosing, type Language } from './language';
import { reportTables } from './report-tables';
import { BUDGET_PATH } from './routes';

async function expectNothingShown(page: Page, language: Language = 'en'): Promise<void> {
  if (language === 'en') {
    await expect(main(page).getByRole('alert')).toContainText(BUDGET_NOT_SHOWN_PHRASE);
  }
  await expect(main(page).getByRole('form', { name: BUDGET_PERIOD_FORM_NAMES[language], exact: true })).toBeVisible();
  await expect(reportTables(page)).toHaveCount(0);
  await expect(planLinks(page)).toHaveCount(0);
}

async function expectRefused(page: Page, language: Language = 'en'): Promise<void> {
  const alert = main(page).getByRole('alert');
  await expect(alert).toContainText(new RegExp(`\\b${String(MOST_MONTHS)}\\b`));
  if (language === 'en') {
    await expect(alert).toContainText(`${String(MOST_MONTHS)} months`);
    await expect(alert).toContainText(FROM_MONTH);
    await expect(alert).toContainText(TO_MONTH);
  }
  await expectNothingShown(page, language);
}

test('refuses an address whose from and to make no period, saying why and showing no figures', async ({ page }) => {
  test.slow();
  await signInForBudget(page);

  for (const query of [
    'from=2026-06',
    'to=2026-06',
    'from=&to=2026-06',
    'from=2026-06&to=',
    'from=2026-06&from=2026-07&to=2026-08',
    'from=2026-06&to=2026-07&to=2026-08',
    'from=2026-6&to=2026-07',
    'from=2026-01&to=2026-13',
    'from=2026-06-01&to=2026-06-30',
    'from=2026-07&to=2026-06',
    'from=1980-01&to=2030-01',
  ]) {
    await page.goto(`${BUDGET_PATH}?${query}`);
    await expectRefused(page);
    await expect(planButton(page)).toHaveCount(0);
  }
});

test('shows a period of 600 months', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, '2000-01', { Food: '1' });
  await planBudget(page, '2049-12', { Food: '2' });

  await page.goto(budgetPath('2000-01', '2049-12'));

  await expectBudgetPeriod(page, '2000-01', '2049-12');
  await expectFigure(budgetTable(page, EXPENSES_TABLE), 'Food', BUDGET_COLUMN, '3');
});

test('refuses a From month later than its To month chosen with Show', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2026-06', '2026-07'));
  await expect(periodForm(page)).toBeVisible();
  await expect(budgetTable(page, SUMMARY_TABLE)).toBeVisible();

  await showBudgetPeriod(page, '2026-07', '2026-06');

  await expectRefused(page);
});

test('refuses a period whose sums are larger than an amount can hold, though each month alone is shown', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, '2026-05', { Food: LARGEST_AMOUNT });
  await planBudget(page, '2026-06', { Food: '1' });
  for (const [month, food] of [
    ['2026-05', Number(LARGEST_AMOUNT).toLocaleString('en-US')],
    ['2026-06', '1'],
  ] as const) {
    await page.goto(budgetPath(month));
    await expectFigure(budgetTable(page, EXPENSES_TABLE), 'Food', BUDGET_COLUMN, food);
  }

  await page.goto(budgetPath('2026-05', '2026-06'));

  await expectNothingShown(page);
});

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`titles the period form and words the refusal in ${language}`, async ({ page }) => {
    await signUpAfterChoosing(page, language, BOOKS_OPEN);
    await page.goto(budgetPath('2026-06', '2026-07'));
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(main(page).getByRole('form', { name: BUDGET_PERIOD_FORM_NAMES[language], exact: true })).toBeVisible();

    await page.goto(budgetPath('2026-07', '2026-06'));

    await expectRefused(page, language);
  });
}
