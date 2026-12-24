import { expect, test, type Browser, type Page } from '@playwright/test';
import { addAccount, BOOKS_OPEN } from './accounts';
import {
  amountField,
  budgetPath,
  budgetTable,
  expectFigure,
  IN_JUNE,
  JUNE,
  main,
  planAddress,
  planBudget,
  planButton,
  saveButton,
  signInForBudget,
} from './budget';
import { memoOf, postEntries } from './entries';
import { spent } from './income-statement';
import { INITIAL_CHART } from './initial-chart';
import { documentLanguage, signUpAfterChoosing, type Language } from './language';
import { BUDGET_PATH, PRIVACY_PATH } from './routes';
import { sidebar } from './sidebar';

test("shows each User only their own budgets and actuals, and leaves them as they were when another User saves the same month", async ({ page, browser }) => {
  test.slow();
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: 'Mine alone', activeFrom: BOOKS_OPEN });
  await postEntries(page, [spent(IN_JUNE, memoOf('Mine'), '1234')]);
  await planBudget(page, JUNE, { Food: '5000', 'Mine alone': '600' });

  const context = await browser.newContext();
  const other = await context.newPage();
  await signInForBudget(other);
  await other.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(other, 'Summary'), 'Total expenses', 'Budget', '0');
  await expectFigure(budgetTable(other, 'Summary'), 'Total expenses', 'Actual', '0');
  await expect(main(other)).not.toContainText('Mine alone');
  await planBudget(other, JUNE, { Food: '77' });
  await context.close();

  await page.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '5,000');
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Actual', '1,234');
});

const NAMES: Readonly<Record<Exclude<Language, 'en'>, string>> = {
  ko: '\uC608\uC0B0',
  ja: '\u4E88\u7B97',
};

const ENGLISH = /\b(Budget|Actual|Difference|Percentage|Plan|Save|Cancel|Show|Month|Summary|Revenue|Expenses?|Net income|Total|Last month|Fill)\b/;

async function addressOfAPlan(browser: Browser): Promise<string> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInForBudget(page);
  const { pathname, search } = new URL(await planAddress(page, JUNE));
  await context.close();
  return `${pathname}${search}`;
}

const foodIn = (language: Language): string => {
  const [living] = INITIAL_CHART[language].Expenses;
  if (living?.kind !== 'group') throw new Error('the initial expenses open with a group');
  return living.members[0]?.name ?? '';
};

async function expectNoEnglish(page: Page): Promise<void> {
  expect(await main(page).ariaSnapshot()).not.toMatch(ENGLISH);
}

for (const language of ['ko', 'ja'] as const) {
  test(`shows the Budget page and its plan in ${language}`, async ({ page, browser }) => {
    test.slow();
    await signUpAfterChoosing(page, language, BOOKS_OPEN);
    const address = await addressOfAPlan(browser);
    const name = NAMES[language];

    await sidebar(page, language).getByRole('link', { name, exact: true }).click();

    await expect(page).toHaveURL((url) => url.pathname === BUDGET_PATH);
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    await expect(main(page).getByRole('table')).toHaveCount(3);
    await expectNoEnglish(page);

    await page.goto(address);

    await expect(amountField(page, foodIn(language))).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    await expectNoEnglish(page);
  });
}

test('shows the Budget page and its plan in English', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath(JUNE));
  await expect(documentLanguage(page)).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'Budget', exact: true })).toBeVisible();

  await planButton(page).click();

  await expect(saveButton(page)).toBeVisible();
  await expect(amountField(page, 'Food')).toBeVisible();
});

for (const [language, budgets] of [
  ['en', /budget/i],
  ['ko', /\uC608\uC0B0/],
  ['ja', /\u4E88\u7B97/],
] as const) {
  test(`names budgets among what the Privacy policy says is stored, in ${language}`, async ({ page }) => {
    await signUpAfterChoosing(page, language);

    await page.goto(PRIVACY_PATH);

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(main(page)).toContainText(budgets);
  });
}
