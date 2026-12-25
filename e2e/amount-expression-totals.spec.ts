import { expect, test, type Locator, type Page } from '@playwright/test';
import { openForm, REFUSED_AMOUNT } from './amount-expressions';
import {
  amountField,
  budgetTable,
  cancelButton,
  expectFigure,
  expectView,
  JUNE,
  openPlan,
  planBudget,
  signInForBudget,
} from './budget';
import { discardDialog } from './dialog';
import { fillButton } from './difference-fill';
import {
  addLines,
  amountShown,
  DAY,
  expectListed,
  lineAmount,
  memoOf,
  submit,
  tickEmpty,
  type Line,
} from './entries';
import { ENTRY_LOG } from './entry-surfaces';
import { INCOME_STATEMENT_PATH, recordServerActionIds } from './routes';
import { sidebar } from './sidebar';

const TWO_EXPRESSIONS: readonly Line[] = [
  { side: 'Debit', account: 'Food', amount: '500+200' },
  { side: 'Debit', account: 'Transportation', amount: '100*3' },
];

async function startLines(page: Page, lines: readonly Line[]): Promise<Locator> {
  const form = await openForm(page, 'Multi-line mode');
  await addLines(form, lines);
  return form;
}

test('counts a valid expression in its Side total and the Difference while it is typed', async ({ page }) => {
  const form = await startLines(page, [{ side: 'Debit', account: 'Food', amount: '500+200' }]);

  await expect(form.getByTestId('debit-total')).toHaveText(amountShown('700'));
  await expect(form.getByTestId('difference')).toHaveText(amountShown('700'));
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('500+200');
  await expect(lineAmount(form, 'Debit', 'Food')).toBeFocused();

  await tickEmpty(form, 'Credit', 'Cash');
  await lineAmount(form, 'Credit', 'Cash').fill('100*3');

  await expect(form.getByTestId('credit-total')).toHaveText(amountShown('300'));
  await expect(form.getByTestId('difference')).toHaveText(amountShown('400'));
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('100*3');
});

test('leaves an incomplete or invalid expression out of the totals and the Difference', async ({ page }) => {
  const form = await startLines(page, [
    { side: 'Debit', account: 'Food', amount: '500+200' },
    { side: 'Debit', account: 'Transportation', amount: '' },
  ]);

  for (const typed of ['1200+', '2(3+4)', '100-500', '1200/0']) {
    await lineAmount(form, 'Debit', 'Transportation').fill(typed);

    await expect(form.getByTestId('debit-total'), typed).toHaveText(amountShown('700'));
    await expect(form.getByTestId('difference'), typed).toHaveText(amountShown('700'));
  }
});

test('fills the Difference from the calculated amounts of the other lines', async ({ page }) => {
  const form = await startLines(page, TWO_EXPRESSIONS);
  await tickEmpty(form, 'Credit', 'Cash');
  await expect(fillButton(form)).toBeEnabled();

  await fillButton(form).click();

  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1000');
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('700');
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue('300');
});

test('calculates, fills the Difference and posts the Entry with one press of Add entry', async ({ page }) => {
  const form = await startLines(page, TWO_EXPRESSIONS);
  const memo = memoOf('Calculated and filled');
  await form.getByLabel('Date').fill(DAY);
  await form.getByLabel('Memo').fill(memo);
  await tickEmpty(form, 'Credit', 'Cash');

  await submit(form);

  await expectListed(page, memo, DAY, [
    { account: 'Food', amount: '700' },
    { account: 'Transportation', amount: '300' },
    { account: 'Cash', amount: '1,000' },
  ]);
});

test('counts a line holding an expression and fills the blank line instead of it', async ({ page }) => {
  const form = await startLines(page, [
    { side: 'Debit', account: 'Food', amount: '1500' },
    { side: 'Credit', account: 'Cash', amount: '500+500' },
  ]);
  await tickEmpty(form, 'Credit', 'Credit card payable');

  await fillButton(form).click();

  await expect(lineAmount(form, 'Credit', 'Credit card payable')).toHaveValue('500');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1000');
});

test('never fills a line holding an invalid expression', async ({ page }) => {
  const form = await startLines(page, [
    { side: 'Debit', account: 'Food', amount: '1500' },
    { side: 'Credit', account: 'Cash', amount: '1500-' },
  ]);
  const sent = recordServerActionIds(page);

  await expect(fillButton(form)).toBeDisabled();
  await submit(form);

  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveJSProperty('validationMessage', REFUSED_AMOUNT);
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1500-');
  expect(sent().size).toBe(0);
});

test('fills and sends nothing on submit while another line holds an invalid expression', async ({ page }) => {
  const form = await startLines(page, [
    { side: 'Debit', account: 'Food', amount: '500+200' },
    { side: 'Debit', account: 'Transportation', amount: '1000+' },
  ]);
  await tickEmpty(form, 'Credit', 'Cash');
  const sent = recordServerActionIds(page);

  await submit(form);

  await expect(lineAmount(form, 'Debit', 'Transportation')).toBeFocused();
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveJSProperty('validationMessage', REFUSED_AMOUNT);
  await expect(lineAmount(form, 'Debit', 'Transportation')).toHaveValue('1000+');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('');
  expect(sent().size).toBe(0);
  await page.reload();
  await expect(ENTRY_LOG.empty(page)).toBeVisible();
});

test('counts a valid expression in the Budget subtotals, totals and summary while it is typed', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);

  await amountField(page, 'Salary').fill('3000+2000');
  await amountField(page, 'Food').fill('400*10');
  await amountField(page, 'Transportation').fill('1000+500*2');

  await expectFigure(budgetTable(page, 'Expenses'), 'Living expenses', 'Budget', '6,000');
  await expectFigure(budgetTable(page, 'Expenses'), 'Total expenses', 'Budget', '6,000');
  await expectFigure(budgetTable(page, 'Revenue'), 'Total revenue', 'Budget', '5,000');
  await expectFigure(budgetTable(page, 'Summary'), 'Total expenses', 'Budget', '6,000');
  await expectFigure(budgetTable(page, 'Summary'), 'Total revenue', 'Budget', '5,000');
  await expectFigure(budgetTable(page, 'Summary'), 'Net income', 'Budget', '-1,000');
  await expect(amountField(page, 'Transportation')).toHaveValue('1000+500*2');
  await expect(amountField(page, 'Transportation')).toBeFocused();
});

test('accepts an expression that comes to 0 in the Budget plan and saves no budget for it', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '1000', Transportation: '2000' });

  await planBudget(page, JUNE, { Food: '500-500', Transportation: '1/3' });

  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '0');
  await expectFigure(budgetTable(page, 'Expenses'), 'Transportation', 'Budget', '0');
});

const LEAVERS = [
  {
    name: 'Cancel',
    leave: (page: Page) => cancelButton(page).click(),
    arrive: (page: Page) => expectView(page, JUNE),
  },
  {
    name: 'a Sidebar link',
    leave: (page: Page) => sidebar(page).getByRole('link', { name: 'Income statement', exact: true }).click(),
    arrive: (page: Page) => expect(page).toHaveURL((url) => url.pathname === INCOME_STATEMENT_PATH),
  },
  {
    name: 'the back button',
    leave: async (page: Page) => {
      await page.evaluate('window.history.back()');
    },
    arrive: (page: Page) => expectView(page, JUNE),
  },
];

for (const { name, leave, arrive } of LEAVERS) {
  test(`asks nothing on leaving by ${name} with an expression equal to the saved amount`, async ({ page }) => {
    await signInForBudget(page);
    await planBudget(page, JUNE, { Food: '1000' });
    await openPlan(page, JUNE);
    await amountField(page, 'Food').fill('400+600');

    await leave(page);

    await arrive(page);
    await expect(discardDialog(page)).toHaveCount(0);
  });
}
