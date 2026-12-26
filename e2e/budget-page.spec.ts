import { expect, test, type Page } from '@playwright/test';
import {
  amountField,
  budgetPath,
  budgetTable,
  expectView,
  JULY,
  JUNE,
  main,
  MAY,
  budgetFrom,
  expectBudgetPeriod,
  periodForm,
  planAddress,
  planButton,
  saveButton,
  savePlan,
  showBudgetPeriod,
  showButton,
  signInForBudget,
  fillAmounts,
  budgetRow,
  expectFigure,
} from './budget';
import { fixToday } from './date-presets';
import { expectRefusedAs, INVALID_MONTH } from './day-input';
import { pageTitle } from './language';
import { BUDGET_PATH, BUDGET_WITHOUT_QUERY, INCOME_STATEMENT_PATH, SIGN_IN_URL, withQuery } from './routes';
import { injectFaults } from './section-faults';
import { busySections, sectionError, tryAgain } from './section-states';
import { BOOKS_OPEN, freshIdentifier, submitTestSignIn } from './session';
import { reportTables } from './report-tables';
import { linkTo, menu, SIGNED_IN_PAGES, sidebar } from './sidebar';
import { expectWithinPhone, PHONE, WIDE } from './viewport';

const budgetLink = (page: Page) => sidebar(page).getByRole('link', { name: 'Budget', exact: true });

async function expectReport(page: Page): Promise<void> {
  await expect(budgetTable(page, 'Summary')).toBeVisible();
  await expect(budgetTable(page, 'Expenses')).toBeVisible();
  await expect(budgetTable(page, 'Revenue')).toBeVisible();
}

test('links to Budget from the Sidebar of every signed-in page, directly below Income statement', async ({ page }) => {
  await signInForBudget(page);

  for (const path of [...SIGNED_IN_PAGES, INCOME_STATEMENT_PATH]) {
    await page.goto(path);
    await expect(budgetLink(page)).toHaveAttribute('href', BUDGET_PATH);
    const names = await sidebar(page).getByRole('link').allTextContents();
    expect(names[names.indexOf('Income statement') + 1]).toBe('Budget');
  }

  await budgetLink(page).click();
  await expect(page).toHaveURL(BUDGET_WITHOUT_QUERY);
  await expect(budgetLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(linkTo(sidebar(page), INCOME_STATEMENT_PATH)).not.toHaveAttribute('aria-current', 'page');
});

test('reaches Budget from the drawer behind Menu at 390px, within the screen', async ({ page }) => {
  await signInForBudget(page);
  await page.setViewportSize(PHONE);

  await menu(page).click();
  await budgetLink(page).click();

  await expect(page).toHaveURL(BUDGET_WITHOUT_QUERY);
  await expectReport(page);
  await expectWithinPhone(page, budgetTable(page, 'Summary'));
});

test('names Budget by one level-1 heading and titles it before Credebi, with the summary above expense above revenue', async ({ page }) => {
  await signInForBudget(page);

  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(budgetPath(JUNE));
    await expect(page.getByRole('heading', { level: 1, name: 'Budget', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page).toHaveTitle(pageTitle('Budget'));
    await expectReport(page);
    const tops = await Promise.all(
      (['Summary', 'Expenses', 'Revenue'] as const).map(
        async (name) => (await budgetTable(page, name).boundingBox())?.y ?? Number.NaN,
      ),
    );
    expect(tops).toEqual([...tops].sort((first, second) => first - second));
    expect(new Set(tops).size).toBe(3);
  }
});

test('sends a signed-out visitor to sign-in and back to the month asked for', async ({ page }) => {
  await page.goto(budgetPath(JUNE));
  await expect(page).toHaveURL(SIGN_IN_URL);

  await submitTestSignIn(page, freshIdentifier(), BOOKS_OPEN);

  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: JUNE, to: JUNE }));
  await expectBudgetPeriod(page, JUNE);
});

test("opens with no month chosen on the month of the browser's day, leaving the address as it was", async ({ page }) => {
  await signInForBudget(page);

  for (const [today, shown] of [
    ['2026-09-30', '2026-09'],
    ['2028-02-01', '2028-02'],
  ] as const) {
    await fixToday(page, today);
    await page.goto(BUDGET_PATH);
    await expectBudgetPeriod(page, shown);
    await expectReport(page);
    await expect(page).toHaveURL(BUDGET_WITHOUT_QUERY);
  }
});

test('puts a chosen month, past or to come, into the address, which a reload and the back button keep', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath(MAY));
  await expectBudgetPeriod(page, MAY);

  for (const month of [JULY, '2030-01', '2019-12']) {
    await showBudgetPeriod(page, month);
    await expectView(page, month);
    await expectReport(page);
  }

  await page.reload();
  await expectBudgetPeriod(page, '2019-12');
  for (const month of ['2030-01', JULY]) {
    await page.goBack();
    await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: month, to: month }));
    await expectBudgetPeriod(page, month);
  }
});

test('refuses an address naming a month that is not one, saying why and showing no figures', async ({ page }) => {
  await signInForBudget(page);

  for (const query of [
    ...['2026-13', '2026-00', '2026-6', 'June', '2026-06-01', ''].map((month) => `from=${month}&to=${month}`),
    `from=${JUNE}&from=${JULY}&to=${JULY}`,
    `from=${JUNE}&to=${JUNE}&to=${JULY}`,
  ]) {
    await page.goto(`${BUDGET_PATH}?${query}`);
    await expect(main(page).getByRole('alert')).toContainText(/month/i);
    await expect(periodForm(page)).toBeVisible();
    await expect(reportTables(page)).toHaveCount(0);
    await expect(planButton(page)).toHaveCount(0);
    await expect(saveButton(page)).toHaveCount(0);
  }
});

test('refuses a month that is not one in the address of a plan, offering no fields', async ({ page }) => {
  await signInForBudget(page);
  const address = await planAddress(page, JUNE);

  await page.goto(address.replaceAll(JUNE, '2026-13'));

  await expect(main(page).getByRole('alert')).toContainText(/month/i);
  await expect(amountField(page, 'Food')).toHaveCount(0);
  await expect(saveButton(page)).toHaveCount(0);
});

test('plans the month of the browser\'s day from the page opened with no month chosen', async ({ page }) => {
  await signInForBudget(page);
  await fixToday(page, '2026-09-15');
  await page.goto(BUDGET_PATH);

  await planButton(page).click();
  await expect(amountField(page, 'Food')).toBeVisible();
  expect(page.url()).toContain('2026-09');
  await fillAmounts(page, { Food: '4000' });
  await savePlan(page, '2026-09');

  await page.goto(budgetPath('2026-09'));
  await expect(budgetRow(page, 'Expenses', 'Food')).toBeVisible();
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

test('refuses a typed month that is incomplete or does not exist, keeping what was typed and the month shown', async ({ page }) => {
  await signInForBudget(page);
  await page.goto(budgetPath(JUNE));
  await expectReport(page);

  for (const typed of ['2026', '202613']) {
    await budgetFrom(page).fill(typed);
    await showButton(page).click();
    await expectRefusedAs(budgetFrom(page), 'en', INVALID_MONTH, 'YYYYMM');
    await expect(budgetFrom(page)).toHaveValue(typed);
    await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: JUNE, to: JUNE }));
  }
});

for (const [visit, path] of [
  ['with a month', budgetPath(JUNE)],
  ['with no month', BUDGET_PATH],
] as const) {
  test(`shows the heading and period form while the report of a visit ${visit} is loading, then the report`, async ({ page }) => {
    await signInForBudget(page);
    const faults = await injectFaults(page, { 'budget.report': 'hold' });

    await page.goto(path, { waitUntil: 'commit' });

    await expect(page.getByRole('heading', { level: 1, name: 'Budget', exact: true })).toBeVisible();
    await expect(periodForm(page)).toBeVisible();
    await expect(busySections(page)).toHaveCount(1);
    await expect(reportTables(page)).toHaveCount(0);

    await faults.release('budget.report');

    await expectReport(page);
    await expect(busySections(page)).toHaveCount(0);
  });

  test(`says the report of a visit ${visit} could not load, and shows it after Try again`, async ({ page }) => {
    await signInForBudget(page);
    const faults = await injectFaults(page, { 'budget.report': 'fail' });

    await page.goto(path);

    await expect(sectionError(page)).toHaveCount(1);
    await expect(periodForm(page)).toBeVisible();
    await expect(reportTables(page)).toHaveCount(0);

    await faults.set({});
    await tryAgain(page).click();

    await expectReport(page);
    await expect(sectionError(page)).toHaveCount(0);
  });
}

test('opens the plan at an address of its own carrying the month, which a reload and the back button keep', async ({ page }) => {
  await signInForBudget(page);
  const address = await planAddress(page, JUNE);

  expect(address).toContain(JUNE);
  expect(new URL(address).href).not.toBe(new URL(budgetPath(JUNE), address).href);

  await page.reload();
  await expect(saveButton(page)).toBeVisible();
  await expect(page).toHaveURL(address);

  await page.goBack();
  await expectView(page, JUNE);
  await page.goForward();
  await expect(saveButton(page)).toBeVisible();
});

test('shows the heading while the plan is loading, then its fields', async ({ page }) => {
  await signInForBudget(page);
  const address = await planAddress(page, JUNE);
  const faults = await injectFaults(page, { 'budget.plan': 'hold' });

  await page.goto(address, { waitUntil: 'commit' });

  await expect(page.getByRole('heading', { level: 1, name: 'Budget', exact: true })).toBeVisible();
  await expect(busySections(page)).toHaveCount(1);
  await expect(amountField(page, 'Food')).toHaveCount(0);

  await faults.release('budget.plan');

  await expect(amountField(page, 'Food')).toBeVisible();
  await expect(saveButton(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
});

test('says the plan could not load, and shows its fields after Try again', async ({ page }) => {
  await signInForBudget(page);
  const address = await planAddress(page, JUNE);
  const faults = await injectFaults(page, { 'budget.plan': 'fail' });

  await page.goto(address);

  await expect(sectionError(page)).toHaveCount(1);
  await expect(amountField(page, 'Food')).toHaveCount(0);

  await faults.set({});
  await tryAgain(page).click();

  await expect(amountField(page, 'Food')).toBeVisible();
  await expect(saveButton(page)).toBeVisible();
  await expect(sectionError(page)).toHaveCount(0);
});
