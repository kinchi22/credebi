import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  budgetPath,
  budgetTable,
  expectBudgetPeriod,
  expectFigure,
  main,
  periodForm,
  planBudget,
  planButton,
  showBudgetPeriod,
  signInForBudget,
} from './budget';
import { LARGEST_AMOUNT } from './difference-fill';
import { documentLanguage, signUpAfterChoosing, type Language } from './language';
import { reportTables } from './report-tables';
import { BUDGET_PATH } from './routes';

const WORDS: Readonly<Record<Language, { readonly form: string; readonly refusal: string }>> = {
  en: {
    form: 'Budget period',
    refusal:
      'That budget was not shown. Check the months: each is a calendar month, From month cannot be later than To month, and the period covers at most 600 months.',
  },
  ko: {
    form: '\uC608\uC0B0 \uAE30\uAC04',
    refusal:
      '\uC608\uC0B0\uC744 \uD45C\uC2DC\uD558\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uAE30\uAC04\uC744 \uD655\uC778\uD558\uC138\uC694. \uAC01 \uAC12\uC740 \uB2EC\uB825\uC0C1\uC758 \uC6D4\uC774\uC5B4\uC57C \uD558\uACE0, \uC2DC\uC791 \uC6D4\uC740 \uC885\uB8CC \uC6D4\uBCF4\uB2E4 \uB2A6\uC744 \uC218 \uC5C6\uC73C\uBA70, \uAE30\uAC04\uC740 \uCD5C\uB300 600\uAC1C\uC6D4\uC785\uB2C8\uB2E4.',
  },
  ja: {
    form: '\u4E88\u7B97\u306E\u671F\u9593',
    refusal:
      '\u4E88\u7B97\u3092\u8868\u793A\u3057\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u671F\u9593\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u305D\u308C\u305E\u308C\u66A6\u306E\u4E0A\u306E\u6708\u3067\u3042\u308B\u5FC5\u8981\u304C\u3042\u308A\u3001\u958B\u59CB\u6708\u306F\u7D42\u4E86\u6708\u3088\u308A\u5F8C\u306B\u3067\u304D\u305A\u3001\u671F\u9593\u306F\u6700\u5927600\u304B\u6708\u3067\u3059\u3002',
  },
};

async function expectRefused(page: Page, language: Language = 'en'): Promise<void> {
  await expect(main(page).getByRole('alert')).toHaveText(WORDS[language].refusal);
  await expect(main(page).getByRole('form', { name: WORDS[language].form, exact: true })).toBeVisible();
  await expect(reportTables(page)).toHaveCount(0);
  await expect(main(page).locator('a[href^="/budget/plan"]')).toHaveCount(0);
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
  await planBudget(page, '1980-01', { Food: '1' });
  await planBudget(page, '2029-12', { Food: '2' });

  await page.goto(budgetPath('1980-01', '2029-12'));

  await expectBudgetPeriod(page, '1980-01', '2029-12');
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
    await expect(main(page).getByRole('form', { name: WORDS[language].form, exact: true })).toBeVisible();

    await page.goto(budgetPath('2026-07', '2026-06'));

    await expectRefused(page, language);
  });
}
