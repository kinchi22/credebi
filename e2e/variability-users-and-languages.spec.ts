import { expect, test, type Page } from '@playwright/test';
import { accountType, addAccount, BOOKS_OPEN, openAdd, openEditIn, row, showSettings } from './accounts';
import { budgetPath, IN_JUNE, JUNE, main, openPlan, planAddress } from './budget';
import { closeDialog } from './dialog';
import { added, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { chooseLanguageAtSettings } from './language';
import { INCOME_STATEMENT_PATH, rangePath } from './routes';
import { accountIdsByName, callProcedure, idNamed, withSession } from './seeding';
import { signIn } from './session';
import { LONG_ACCOUNT_NAME } from './shares';
import { expectNoSidewaysScroll, PHONE } from './viewport';
import {
  CHECKBOX_NAME,
  expectMarkAfterName,
  expectNoMark,
  expectParts,
  fixedCheckbox,
  fixedMark,
  fixedName,
  headerOf,
  PART_NAMES,
  signInWithFixedAccounts,
} from './variability';

const STATEMENT = rangePath(INCOME_STATEMENT_PATH, '2026-06-01', '2026-06-30');

async function signInWithEntries(page: Page): Promise<void> {
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Rent'), '1000', added('Rent')),
    earned(IN_JUNE, memoOf('Retainer'), '5000', added('Retainer')),
  ]);
}

for (const language of ['ko', 'ja'] as const) {
  test(`names the rows, the checkbox and the icon's text in ${language}`, async ({ page }) => {
    test.slow();
    await signInWithEntries(page);
    const plan = await planAddress(page, JUNE);
    await chooseLanguageAtSettings(page, language);
    const rowNamed = (name: string | RegExp) =>
      main(page).getByRole('rowheader', typeof name === 'string' ? { name, exact: true } : { name });

    for (const path of [STATEMENT, budgetPath(JUNE)]) {
      await page.goto(path);
      for (const type of ['Expenses', 'Revenue'] as const) {
        for (const name of PART_NAMES[language][type]) {
          await expect(rowNamed(name)).toBeVisible();
        }
      }
      await expect(rowNamed(fixedName('Rent', language))).toBeVisible();
    }

    await page.goto(plan);
    for (const type of ['Expenses', 'Revenue'] as const) {
      for (const name of PART_NAMES[language][type]) {
        await expect(rowNamed(name)).toBeVisible();
      }
    }
    await expect(rowNamed(fixedName('Rent', language))).toBeVisible();

    await page.goto('/settings');
    const listed = row(accountType(page, 'Expenses', language), 'Rent', language);
    await expectMarkAfterName(listed, 'Rent', language);
    for (const [type, name] of [
      ['Expenses', 'Rent'],
      ['Revenue', 'Retainer'],
    ] as const) {
      const dialog = await openEditIn(page, language, type, name, 'account');
      await expect(fixedCheckbox(dialog, type, language)).toBeChecked();
      await expect(dialog.getByText(CHECKBOX_NAME[language][type], { exact: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });
}

test.describe('at 390px', () => {
  test.use({ viewport: PHONE });

  test('fits a long fixed Account, the checkbox and the parts with no sideways scroll', async ({ page }) => {
    test.slow();
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await addAccount(page, 'Expenses', { name: LONG_ACCOUNT_NAME, activeFrom: BOOKS_OPEN, fixed: true });
    await postEntries(page, [spent(IN_JUNE, memoOf('Long'), '125000000000', added(LONG_ACCOUNT_NAME))]);

    await showSettings(page);
    await expect(fixedMark(row(accountType(page, 'Expenses'), LONG_ACCOUNT_NAME))).toBeVisible();
    await expectNoSidewaysScroll(page);
    const dialog = await openAdd(page, 'Expenses', 'account');
    await expect(fixedCheckbox(dialog, 'Expenses')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await closeDialog(dialog);

    await page.goto(STATEMENT);
    await expectParts(
      statementTable(page, 'Expenses'),
      'Expenses',
      ['125,000,000,000', '100.0%'],
      ['0', '0.0%'],
    );
    await expectNoSidewaysScroll(page);

    await page.goto(budgetPath(JUNE));
    await expect(main(page).getByRole('rowheader', { name: 'Fixed expenses', exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await openPlan(page, JUNE);
    await expect(main(page).getByRole('rowheader', { name: 'Fixed expenses', exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test("shows no User another's marks, and lets none change them", async ({ page, browser }) => {
  await signInWithEntries(page);
  const rent = await withSession(page, async (api) => idNamed(await accountIdsByName(api), 'Rent', 'account'));
  const context = await browser.newContext();
  const other = await context.newPage();
  await signIn(other, { accountsStartOn: BOOKS_OPEN });
  await addAccount(other, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await postEntries(other, [spent(IN_JUNE, memoOf('Theirs'), '300', added('Rent'))]);

  const edit = { id: rent, name: 'Rent', description: '', groupId: null, activeFrom: BOOKS_OPEN, activeUntil: null };
  await withSession(page, (api) => callProcedure(api, 'accounts.edit', { ...edit, fixed: true }));

  const status = await withSession(other, async (api) => {
    const response = await api.post('/api/trpc/accounts.edit', { data: { ...edit, fixed: false } });
    return response.status();
  });
  expect(status, "another User's Account is not found").toBe(404);

  await other.goto(STATEMENT);
  await expectParts(statementTable(other, 'Expenses'), 'Expenses', ['0', '0.0%'], ['300', '100.0%']);
  await expectNoMark(headerOf(statementTable(other, 'Expenses'), 'Rent'));
  await context.close();

  await page.goto(STATEMENT);
  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['1,000', '100.0%'], ['0', '0.0%']);
  await expectMarkAfterName(headerOf(statementTable(page, 'Expenses'), fixedName('Rent')), 'Rent');
});
