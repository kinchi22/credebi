import { expect, test, type Page } from '@playwright/test';
import { addAccount, boxOf, BOOKS_OPEN, openEdit, save, showSettings } from './accounts';
import { IN_JUNE } from './budget';
import { added, changeEntryDay, deleteListed, entryOn, listedEntry, memoOf, postEntries } from './entries';
import { earned, spent, statementTable } from './income-statement';
import { barOf, expectNoBars, expectScaledSections } from './report-bars';
import { amountCell, collapseGroup, reportRow } from './report-tables';
import { ENTRIES_PATH, INCOME_STATEMENT_PATH, rangePath } from './routes';
import { signIn } from './session';
import { NO_SHARE, SEMIBOLD, textBox, textStyle } from './shares';
import {
  addFixed,
  expectParts,
  fixedCheckbox,
  fixedName,
  signInWithFixedAccounts,
} from './variability';
import { PHONE, WIDE } from './viewport';

const JUNE = rangePath(INCOME_STATEMENT_PATH, '2026-06-01', '2026-06-30');

const MAY = rangePath(INCOME_STATEMENT_PATH, '2026-05-01', '2026-05-31');

type Memos = Readonly<Record<'phone' | 'food', string>>;

async function signInWithSplit(page: Page): Promise<Memos> {
  const memos: Memos = { phone: memoOf('Phone'), food: memoOf('Food') };
  await signInWithFixedAccounts(page);
  await addFixed(page, 'Expenses', 'Phone', 'Living expenses');
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Rent'), '150000', added('Rent')),
    spent(IN_JUNE, memos.phone, '30000', added('Phone')),
    spent(IN_JUNE, memos.food, '100000'),
    spent(IN_JUNE, memoOf('Bus'), '20000', 'Transportation'),
    earned(IN_JUNE, memoOf('Retainer'), '400000', added('Retainer')),
    earned(IN_JUNE, memoOf('Pay'), '100000'),
  ]);
  return memos;
}

async function expectSplit(page: Page): Promise<void> {
  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['180,000', '60.0%'], ['120,000', '40.0%']);
  await expectParts(statementTable(page, 'Revenue'), 'Revenue', ['400,000', '80.0%'], ['100,000', '20.0%']);
}

test('shows the fixed and then the variable total below each total, with its Share, over grouped and ungrouped Accounts, leaving every other row as it was', async ({ page }) => {
  await signInWithSplit(page);
  await page.goto(JUNE);
  const expenses = statementTable(page, 'Expenses');
  const revenue = statementTable(page, 'Revenue');

  await expect(expenses.getByRole('rowheader')).toHaveText([
    'Living expenses',
    'Food',
    'Transportation',
    'Other living expenses',
    fixedName('Phone'),
    fixedName('Rent'),
    'Total expenses',
    'Fixed expenses',
    'Variable expenses',
  ]);
  await expect(revenue.getByRole('rowheader')).toHaveText([
    'Salary',
    fixedName('Retainer'),
    'Total revenue',
    'Fixed revenue',
    'Variable revenue',
  ]);
  await expectSplit(page);
  await expect(amountCell(expenses, 'Total expenses')).toHaveText('300,000');
  await expect(amountCell(revenue, 'Total revenue')).toHaveText('500,000');
  await expect(amountCell(expenses, 'Living expenses')).toHaveText('150,000');
  const totals = statementTable(page, 'Totals');
  await expect(totals.getByRole('rowheader')).toHaveText(['Total revenue', 'Total expenses', 'Net income']);
  await expect(amountCell(totals, 'Net income')).toHaveText('200,000');
});

test('sets the four rows indented in Regular weight with no bar, the bars of the other rows as before', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addFixed(page, 'Expenses', 'Rent');
  await addAccount(page, 'Expenses', { name: 'Snacks', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Food'), '1000'),
    spent(IN_JUNE, memoOf('Rent'), '1000', added('Rent')),
    spent(IN_JUNE, memoOf('Snacks'), '800', added('Snacks')),
  ]);
  await page.goto(JUNE);
  const expenses = statementTable(page, 'Expenses');

  for (const [table, total, labels] of [
    [expenses, 'Total expenses', ['Fixed expenses', 'Variable expenses']],
    [statementTable(page, 'Revenue'), 'Total revenue', ['Fixed revenue', 'Variable revenue']],
  ] as const) {
    await expectNoBars(table, labels);
    const totalName = await textBox(reportRow(table, total).getByRole('rowheader'));
    for (const label of labels) {
      const name = reportRow(table, label).getByRole('rowheader');
      expect((await textBox(name)).left, `${label} is indented`).toBeGreaterThan(totalName.left);
      expect((await textStyle(name)).fontWeight, `${label} is in Regular weight`).toBeLessThan(SEMIBOLD - 100);
      expect((await textStyle(amountCell(table, label))).fontWeight, `the amount of ${label}`).toBeLessThan(SEMIBOLD - 100);
    }
  }
  await expectScaledSections(page, JUNE, [
    {
      table: expenses,
      rows: [
        ['Living expenses', 1000],
        ['Food', 1000],
        ['Snacks', 800],
      ],
      total: 'Total expenses',
    },
  ]);
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(JUNE);
    const ofFood = await boxOf(barOf(reportRow(expenses, 'Food')), 'the bar of Food');
    const ofRent = await boxOf(barOf(reportRow(expenses, fixedName('Rent'))), 'the bar of Rent');
    expect(ofRent.width, 'a fixed Account has the bar its amount gives').toBeCloseTo(ofFood.width, 0);
    expect(ofRent.x).toBeCloseTo(ofFood.x, 0);
  }
});

test('shows the rows with no fixed Account, fixed at 0, and an em dash for each Share while a total is 0', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [spent(IN_JUNE, memoOf('Food'), '900')]);
  await page.goto(JUNE);

  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['0', '0.0%'], ['900', '100.0%']);
  await expectParts(statementTable(page, 'Revenue'), 'Revenue', ['0', NO_SHARE], ['0', NO_SHARE]);
});

test('shows both parts with an em dash where they offset to a total of 0', async ({ page }) => {
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Rent'), '100', added('Rent')),
    entryOn(IN_JUNE, memoOf('Refund'), 'Cash', 'Transportation', '100'),
  ]);
  await page.goto(JUNE);

  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['100', NO_SHARE], ['-100', NO_SHARE]);
});

test('shows a fixed total below zero and a Share above 100% without clamping them', async ({ page }) => {
  await signInWithFixedAccounts(page);
  await postEntries(page, [
    entryOn(IN_JUNE, memoOf('Rent back'), 'Cash', added('Rent'), '500'),
    spent(IN_JUNE, memoOf('Food'), '1500'),
  ]);
  await page.goto(JUNE);

  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['-500', '-50.0%'], ['1,500', '150.0%']);
});

test('counts the Accounts of a Collapsed group, keeping every figure', async ({ page }) => {
  await signInWithSplit(page);
  await page.goto(JUNE);
  await expectSplit(page);

  await collapseGroup(statementTable(page, 'Expenses'), 'Living expenses');

  await expectSplit(page);
  await page.reload();
  await expectSplit(page);
});

test('follows the split after an Entry is corrected and another deleted', async ({ page }) => {
  test.slow();
  const memos = await signInWithSplit(page);
  await page.goto(JUNE);
  await expectSplit(page);

  await page.goto(ENTRIES_PATH);
  await changeEntryDay(page, memos.phone, '2026-05-15');
  await deleteListed(listedEntry(page, memos.food));
  await page.goto(JUNE);

  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['150,000', '88.2%'], ['20,000', '11.8%']);
});

test('splits the days chosen alone', async ({ page }) => {
  await signInWithSplit(page);
  await postEntries(page, [spent('2026-05-31', memoOf('May rent'), '70', added('Rent'))]);
  await page.goto(MAY);

  await expectParts(statementTable(page, 'Expenses'), 'Expenses', ['70', '100.0%'], ['0', '0.0%']);
  await page.goto(JUNE);
  await expectSplit(page);
});

test('shows a change of the mark on a period long past, changing no total', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [spent('2019-03-10', memoOf('Food'), '800')]);
  const march = rangePath(INCOME_STATEMENT_PATH, '2019-03-01', '2019-03-31');
  const expenses = statementTable(page, 'Expenses');

  for (const [fixed, inFixed, inVariable] of [
    [true, ['800', '100.0%'], ['0', '0.0%']],
    [false, ['0', '0.0%'], ['800', '100.0%']],
  ] as const) {
    await showSettings(page);
    const dialog = await openEdit(page, 'Expenses', 'Food');
    await fixedCheckbox(dialog, 'Expenses').setChecked(fixed);
    await save(dialog);
    await page.goto(march);
    await expectParts(expenses, 'Expenses', inFixed, inVariable);
    await expect(amountCell(expenses, 'Total expenses')).toHaveText('800');
  }
});
