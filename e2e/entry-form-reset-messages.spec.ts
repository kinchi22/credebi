import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addAccount,
  addOldWallet,
  OLD_WALLET,
  remove,
  showSettings,
  WALLET_ENDED,
  WALLET_IN_USE,
} from './accounts';
import {
  accountChoice,
  added,
  addLine,
  dateField,
  DAY,
  lineAmount,
  memoOf,
  nameOf,
  notActiveMark,
  offeredTitle,
  openEntryForm,
  openTitleField,
  postEntries,
  submit,
  titleField,
  type Line,
} from './entries';
import {
  expectAsFirstOpened,
  openBooksForReset,
  pressReset,
  resetButton,
  typeSomething,
} from './entry-form-reset';
import { chooseTemplate, fillFormFrom, SALARY_LINES, saveTemplates, uniqueTitle } from './entry-templates';
import { NEEDS_MULTI_LINE_MODE } from './help-tip';
import { abortServerActions, ENTRIES_PATH } from './routes';
import { MODES } from './sheet-tab-places';
import { BOOKS_OPEN, signIn } from './session';
import { type EntryFormMode } from './settings';

const needsMultiLineMark = (page: Page): Locator => page.getByText(NEEDS_MULTI_LINE_MODE, { exact: true });

test('brings both totals and the Difference back to 0 and makes Fill difference unavailable', async ({ page }) => {
  const form = await openBooksForReset(page, 'Multi-line mode');
  await addLine(form, { side: 'Debit', account: 'Food', amount: '900' });
  await addLine(form, { side: 'Credit', account: 'Cash', amount: '400' });
  await expect(form.getByTestId('difference')).toHaveText('500');

  await pressReset(form);

  await expectAsFirstOpened(form, 'Multi-line mode');
});

test('removes the refusal of an unbalanced Entry', async ({ page }) => {
  const form = await openBooksForReset(page, 'Multi-line mode');
  await addLine(form, { side: 'Debit', account: 'Food', amount: '900' });
  await addLine(form, { side: 'Credit', account: 'Cash', amount: '400' });
  await submit(form);
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(resetButton(form)).toBeEnabled();

  await pressReset(form);

  await expectAsFirstOpened(form, 'Multi-line mode');
});

for (const mode of MODES) {
  test(`is available again after a save that failed in ${mode}, and removes its refusal`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    if (mode === 'Two-line mode') {
      await accountChoice(form, 'Debit', 'Food').check();
      await accountChoice(form, 'Credit', 'Cash').check();
      await form.getByLabel('Amount').fill('500');
    } else {
      await addLine(form, { side: 'Debit', account: 'Food', amount: '500' });
      await addLine(form, { side: 'Credit', account: 'Cash', amount: '500' });
    }
    await abortServerActions(page, ENTRIES_PATH);
    await submit(form);
    await expect(form.getByRole('alert')).toBeVisible();
    await expect(resetButton(form)).toBeEnabled();

    await pressReset(form);

    await expectAsFirstOpened(form, mode);
  });
}

test('is available with only a refusal left in an otherwise empty form', async ({ page }) => {
  const form = await openBooksForReset(page, 'Multi-line mode');
  await expect(resetButton(form)).toBeDisabled();
  await submit(form);
  await expect(form.getByRole('alert')).toBeVisible();

  await expect(resetButton(form)).toBeEnabled();
  await pressReset(form);

  await expectAsFirstOpened(form, 'Multi-line mode');
});

async function markWallet(form: Locator, mode: EntryFormMode): Promise<void> {
  await dateField(form).fill(WALLET_IN_USE);
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', nameOf(OLD_WALLET)).check();
    await form.getByLabel('Amount').fill('500');
  } else {
    await addLine(form, { side: 'Debit', account: OLD_WALLET, amount: '500' });
    await addLine(form, { side: 'Credit', account: 'Cash', amount: '500' });
  }
  await dateField(form).fill(WALLET_ENDED);
}

for (const mode of MODES) {
  test(`removes the Not active on this day mark and its refusal in ${mode}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await addOldWallet(page);
    const form = await openEntryForm(page, mode);
    await markWallet(form, mode);
    await expect(notActiveMark(form)).toBeVisible();
    await submit(form);
    await expect(form.getByRole('alert')).toBeVisible();

    await pressReset(form);

    await expect(notActiveMark(form)).toHaveCount(0);
    await expectAsFirstOpened(form, mode, OLD_WALLET);
  });
}

test('removes the Needs Multi-line mode mark a frequent entry left, with nothing else in the form', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  await openBooksForReset(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines: SALARY_LINES }]);
  const form = await openEntryForm(page, 'Two-line mode');
  await chooseTemplate(page, title);
  await expect(needsMultiLineMark(page)).toBeVisible();

  await expect(resetButton(form)).toBeEnabled();
  await pressReset(form);

  await expect(needsMultiLineMark(page)).toHaveCount(0);
  await expectAsFirstOpened(form, 'Two-line mode');
});

test('removes the Needs Multi-line mode mark a chosen Title left', async ({ page }) => {
  const title = uniqueTitle('Split');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [{ day: DAY, title, memo: memoOf('Split'), lines: SALARY_LINES }]);
  const form = await openEntryForm(page, 'Two-line mode');
  await openTitleField(titleField(form));
  await offeredTitle(page, title).click();
  await expect(needsMultiLineMark(page)).toBeVisible();

  await pressReset(form);

  await expect(needsMultiLineMark(page)).toHaveCount(0);
  await expectAsFirstOpened(form, 'Two-line mode');
});

test('removes the notice of lines left out of a frequent entry', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Gone');
  const spare = added('Spare wallet');
  const lines: readonly Line[] = [
    { side: 'Debit', account: spare, amount: '700' },
    { side: 'Debit', account: 'Food', amount: '300' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: spare.added, activeFrom: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines }]);
  await showSettings(page);
  await remove(page, 'Assets', spare.added);
  const form = await openEntryForm(page, 'Multi-line mode');
  await fillFormFrom(page, title);
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('300');
  await expect(form.getByText(/left out/i)).toBeVisible();

  await pressReset(form);

  await expect(page.getByText(/left out/i)).toHaveCount(0);
  await expectAsFirstOpened(form, 'Multi-line mode');
  await typeSomething(form);
  await expect(page.getByText(/left out/i)).toHaveCount(0);
});
