import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  BUDGET_NOT_SHOWN_PHRASE,
  budgetPath,
  budgetTable,
  expectBudgetPeriod,
  expectFigure,
  main,
  periodForm,
  planBudget,
  planButton,
  planLinks,
  showBudgetPeriod,
  signInForBudget,
} from './budget';
import { LARGEST_AMOUNT } from './difference-fill';
import { documentLanguage, signUpAfterChoosing, type Language } from './language';
import { reportTables } from './report-tables';
import { BUDGET_PATH } from './routes';

const FORM_NAMES: Readonly<Record<Language, string>> = {
  en: 'Budget period',
  ko: '\uC608\uC0B0 \uAE30\uAC04',
  ja: '\u4E88\u7B97\u306E\u671F\u9593',
};

const MONTH_LIMIT = '600';

async function expectRefused(page: Page, language: Language = 'en'): Promise<void> {
  const alert = main(page).getByRole('alert');
  await expect(alert).toContainText(MONTH_LIMIT);
  if (language === 'en') {
    await expect(alert).toContainText(BUDGET_NOT_SHOWN_PHRASE);
    await expect(alert).toContainText(`${MONTH_LIMIT} months`);
  }
  await expect(main(page).getByRole('form', { name: FORM_NAMES[language], exact: true })).toBeVisible();
  await expect(reportTables(page)).toHaveCount(0);
  await expect(planLinks(page)).toHaveCount(0);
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
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '3');
});

test('refuses a From month later than its To month chosen with Show', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath('2026-06', '2026-07'));
  await expect(periodForm(page)).toBeVisible();
  await expect(budgetTable(page, 'Summary')).toBeVisible();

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
    await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', food);
  }

  await page.goto(budgetPath('2026-05', '2026-06'));

  await expectRefused(page);
});

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`titles the period form and words the refusal in ${language}`, async ({ page }) => {
    await signUpAfterChoosing(page, language, BOOKS_OPEN);
    await page.goto(budgetPath('2026-06', '2026-07'));
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(main(page).getByRole('form', { name: FORM_NAMES[language], exact: true })).toBeVisible();

    await page.goto(budgetPath('2026-07', '2026-06'));

    await expectRefused(page, language);
  });
}
