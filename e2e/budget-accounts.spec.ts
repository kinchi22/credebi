import { expect, test, type Page } from '@playwright/test';
import {
  addAccount,
  BOOKS_OPEN,
  confirmDelete,
  editAccount,
  openDelete,
  remove,
  showEndedAccounts,
  showSettings,
} from './accounts';
import {
  amountField,
  budgetPath,
  budgetTable,
  expectAmounts,
  expectFigure,
  expectFigures,
  IN_JUNE,
  JUNE,
  main,
  MAY,
  openPlan,
  planBudget,
  saveButton,
  signInForBudget,
} from './budget';
import { added, deleteListed, entryOn, listedEntry, memoOf, postEntries } from './entries';
import { reportRow } from './report-tables';

const PETS = 'Pet care';

const petRow = (page: Page) => reportRow(budgetTable(page, 'Expenses'), PETS);

async function signInWithPets(page: Page): Promise<void> {
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: PETS, activeFrom: BOOKS_OPEN });
}

test('offers in a plan only the Accounts whose Active period reaches the month', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: 'Ended before', activeFrom: BOOKS_OPEN, activeUntil: '2026-05-31' });
  await addAccount(page, 'Expenses', { name: 'Ends mid-month', activeFrom: BOOKS_OPEN, activeUntil: '2026-06-15' });
  await addAccount(page, 'Expenses', { name: 'Starts mid-month', activeFrom: '2026-06-15' });
  await addAccount(page, 'Expenses', { name: 'Starts after', activeFrom: '2026-07-01' });

  await openPlan(page, JUNE);

  await expect(amountField(page, 'Ends mid-month')).toBeVisible();
  await expect(amountField(page, 'Starts mid-month')).toBeVisible();
  await expect(amountField(page, 'Ended before')).toHaveCount(0);
  await expect(amountField(page, 'Starts after')).toHaveCount(0);
});

test("keeps an ended Account's earlier budgets, ignores a month its Active period no longer reaches, and counts it again when widened", async ({ page }) => {
  test.slow();
  await signInWithPets(page);
  await planBudget(page, MAY, { [PETS]: '500' });
  await planBudget(page, JUNE, { [PETS]: '700', Food: '100' });

  await showSettings(page);
  await editAccount(page, 'Expenses', PETS, { activeUntil: '2026-05-31' });

  await page.goto(budgetPath(MAY));
  await expectFigure(budgetTable(page, 'Expenses'), PETS, 'Budget', '500');
  await page.goto(budgetPath(JUNE));
  await expectFigures(budgetTable(page, 'Summary'), [['Total expenses', '100', '0', '100', '0%']]);
  await expect(petRow(page)).toHaveCount(0);

  await showSettings(page);
  await showEndedAccounts(page).check();
  await editAccount(page, 'Expenses', PETS, { activeUntil: '2026-06-30' });
  await page.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(page, 'Expenses'), PETS, 'Budget', '700');
});

for (const [kind, prepare] of [
  ['no Entry ever named', () => Promise.resolve()],
  [
    'only a deleted Entry named',
    async (page: Page) => {
      const memo = memoOf('Mistaken');
      await postEntries(page, [entryOn(IN_JUNE, memo, added(PETS), 'Cash', '10')]);
      await page.goto('/entries');
      await deleteListed(listedEntry(page, memo));
      await expect(listedEntry(page, memo)).toHaveCount(0);
    },
  ],
] as const) {
  test(`removes an Account ${kind}, its budgets with it, after a confirmation that says so`, async ({ page }) => {
    test.slow();
    await signInWithPets(page);
    await planBudget(page, MAY, { [PETS]: '500' });
    await planBudget(page, JUNE, { [PETS]: '700', Food: '100' });
    await prepare(page);

    await showSettings(page);
    const dialog = await openDelete(page, 'Expenses', PETS);
    await expect(dialog).toContainText(/budget/i);
    await confirmDelete(dialog);
    await expect(dialog).toBeHidden();

    for (const [month, total] of [
      [MAY, '0'],
      [JUNE, '100'],
    ] as const) {
      await page.goto(budgetPath(month));
      await expectFigure(budgetTable(page, 'Summary'), 'Total expenses', 'Budget', total);
      await expect(petRow(page)).toHaveCount(0);
    }

    await addAccount(page, 'Expenses', { name: PETS, activeFrom: BOOKS_OPEN });
    await page.goto(budgetPath(JUNE));
    await expectFigure(budgetTable(page, 'Expenses'), PETS, 'Budget', '0');
  });
}

test('refuses a save naming an Account removed since the plan was opened, saving nothing and keeping what was typed', async ({ page }) => {
  test.slow();
  await signInWithPets(page);
  await openPlan(page, JUNE);
  const address = page.url();
  await amountField(page, PETS).fill('500');
  await amountField(page, 'Food').fill('900');

  const other = await page.context().newPage();
  await showSettings(other);
  await remove(other, 'Expenses', PETS);
  await other.close();
  await saveButton(page).click();

  await expect(main(page).getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(address);
  await expectAmounts(page, { Food: 900 });
  await page.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '0');
});
