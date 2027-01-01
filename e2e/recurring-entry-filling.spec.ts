import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { addAccount, BOOKS_OPEN, remove, showSettings } from './accounts';
import { discardDialog, keepEditing } from './dialog';
import {
  added,
  dateField,
  entryForm,
  lineAmount,
  lineGroup,
  listedEntry,
  notActiveMark,
  openEntryForm,
  submit,
  titleField,
  type Line,
} from './entries';
import {
  addEntryButton,
  expectFormEmpty,
  expectLinesFilled,
  expectTwoLineFilled,
  memoField,
  SALARY_LINES,
  uniqueTitle,
} from './entry-templates';
import { shownDay } from './day-input';
import { fixToday } from './date-presets';
import { NEEDS_MULTI_LINE_MODE } from './help-tip';
import {
  chooseRecurring,
  enterTitled,
  expectFormDay,
  fillFromRecurring,
  monthly,
  recurring,
  saveRecurring,
  startOn,
  TODAY,
} from './recurring-entries';
import { signIn } from './session';
import { setEntryFormMode } from './settings';
import { expectFormTakesInput } from './loading-indicator';

const OWN_DAY = '2026-12-08';

test('fills every field and the missed month\'s day, posts nothing until Add entry, and keeps that day after it', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Rent');
  const form = await startOn(page);
  await saveRecurring(page, recurring(title, '8000'), monthly('2026-11-05'));
  const other = await enterTitled(page, uniqueTitle('Other'), '2026-12-01');

  await fillFromRecurring(page, title);

  await expect(titleField(form)).toHaveValue(title);
  await expect(memoField(form)).toHaveValue(`memo of ${title}`);
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '8000' });
  await expectFormDay(page, '2026-11-05');
  await expect(addEntryButton(form)).toBeFocused();
  await expect(listedEntry(page, other)).toBeVisible();
  await expect(page.getByTestId('entry')).toHaveCount(1);

  await page.keyboard.press('Enter');

  const posted = listedEntry(page, `memo of ${title}`);
  await expect(posted).toHaveCount(1);
  await expect(posted).toContainText('2026-11-05');
  await expect(titleField(form)).toHaveValue('');
  await expectFormDay(page, '2026-11-05');
});

test('fills the day of one chosen before its day, puts focus on its blank amount, and posts the day the User changed it to', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Power');
  const form = await startOn(page);
  await saveRecurring(page, recurring(title, ''), monthly('2026-12-15'));

  await fillFromRecurring(page, title);

  await expectFormDay(page, '2026-12-15');
  await expect(form.getByLabel('Amount')).toBeFocused();
  await page.keyboard.type('4100');
  await dateField(form).fill('2026-12-09');
  await submit(form);
  const posted = listedEntry(page, `memo of ${title}`);
  await expect(posted).toContainText('2026-12-09');
  await expect(posted).toContainText('4,100');
});

test('fills every line and the day in Multi-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const form = await startOn(page, TODAY, 'Multi-line mode');
  await saveRecurring(page, { title, memo: '', lines: SALARY_LINES }, monthly('2026-12-25'), 'Multi-line mode');

  await fillFromRecurring(page, title);

  await expect(titleField(form)).toHaveValue(title);
  await expectLinesFilled(form, SALARY_LINES);
  await expectFormDay(page, '2026-12-25');
});

test('asks before replacing the User\'s own input, keeping the day too on Keep editing, and fills the day on Discard', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Dinner');
  const form = await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-15'));
  const own = `My own memo ${randomUUID()}`;
  await dateField(form).fill(OWN_DAY);
  await memoField(form).fill(own);
  const question = discardDialog(page);

  await chooseRecurring(page, title);
  await keepEditing(form, memoField(form), own);
  await expectFormDay(page, OWN_DAY);

  await chooseRecurring(page, title);
  await question.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(question).toBeHidden();
  await expect(memoField(form)).toHaveValue(`memo of ${title}`);
  await expectFormDay(page, '2026-12-15');
});

test('replaces a day alone that the User changed, without a question', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Dinner');
  const form = await startOn(page);
  await saveRecurring(page, recurring(title), monthly('2026-12-15'));
  await dateField(form).fill(OWN_DAY);

  await fillFromRecurring(page, title);

  await expect(discardDialog(page)).toHaveCount(0);
  await expectFormDay(page, '2026-12-15');
});

test('leaves the Two-line mode form, its day included, for one it cannot hold, and says it needs Multi-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  await startOn(page, TODAY, 'Multi-line mode');
  await saveRecurring(page, { title, memo: '', lines: SALARY_LINES }, monthly('2026-12-25'), 'Multi-line mode');
  await setEntryFormMode(page, 'Two-line mode');
  await page.goto('/entries');
  const form = entryForm(page);
  await expectFormTakesInput(form);
  await dateField(form).fill(OWN_DAY);

  await chooseRecurring(page, title);

  await expect(page.getByText(NEEDS_MULTI_LINE_MODE, { exact: true })).toBeVisible();
  await expectFormEmpty(form);
  await expect(dateField(form)).toHaveValue(shownDay(OWN_DAY));
});

test('marks an Account that is not active on the day filled, and posts nothing', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Wallet');
  const wallet = added('Late wallet');
  await fixToday(page, TODAY);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: wallet.added, activeFrom: '2026-12-01' });
  const form = await openEntryForm(page, 'Two-line mode');
  const lines: readonly Line[] = [
    { side: 'Debit', account: wallet, amount: '600' },
    { side: 'Credit', account: 'Cash', amount: '600' },
  ];
  await saveRecurring(page, { title, memo: '', lines }, monthly('2026-11-05'));
  const other = await enterTitled(page, uniqueTitle('Other'), '2026-12-01');

  await fillFromRecurring(page, title);

  await expectFormDay(page, '2026-11-05');
  await expect(notActiveMark(lineGroup(form, 'Debit', wallet))).toBeVisible();
  await submit(form);
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(listedEntry(page, other)).toBeVisible();
  await expect(page.getByTestId('entry')).toHaveCount(1);
});

test('fills the rest of one whose Account was removed, with its day', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Gone');
  const spare = added('Spare wallet');
  await fixToday(page, TODAY);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: spare.added, activeFrom: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  const lines: readonly Line[] = [
    { side: 'Debit', account: spare, amount: '700' },
    { side: 'Debit', account: 'Food', amount: '300' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ];
  await saveRecurring(page, { title, memo: '', lines }, monthly('2026-12-15'), 'Multi-line mode');
  await showSettings(page);
  await remove(page, 'Assets', spare.added);
  await page.goto('/entries');
  const form = entryForm(page);

  await fillFromRecurring(page, title);

  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('300');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1000');
  await expect(form.getByText(/left out/i)).toBeVisible();
  await expectFormDay(page, '2026-12-15');
});
