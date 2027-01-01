import { expect, type Locator, type Page } from '@playwright/test';
import { dayInBrowser } from './accounts';
import { shownDay } from './day-input';
import { fillButton } from './difference-fill';
import {
  accountChoice,
  accountTicks,
  addLine,
  amountShown,
  dateField,
  expectOffered,
  fillHeading,
  lineGroups,
  listedEntry,
  memoOf,
  openEntryForm,
  openTitleField,
  postEntries,
  submit,
  titled,
  titleField,
  titleList,
  type AddedAccount,
} from './entries';
import { expectFormEmpty, expectTwoLineFilled, memoField } from './entry-templates';
import { BOOKS_OPEN, signIn } from './session';
import { type EntryFormMode } from './settings';

export const RESET = 'Reset';

export const resetButton = (scope: Locator, name: string = RESET): Locator =>
  scope.getByRole('button', { name, exact: true });

export async function openBooksForReset(page: Page, mode: EntryFormMode): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  return openEntryForm(page, mode);
}

export async function pressReset(form: Locator): Promise<void> {
  await resetButton(form).click();
  await expect(resetButton(form)).toBeDisabled();
}

export async function expectAsFirstOpened(
  form: Locator,
  mode: EntryFormMode,
  ...extra: readonly AddedAccount[]
): Promise<void> {
  await expectFormEmpty(form);
  await expect(dateField(form)).toHaveValue(shownDay(await dayInBrowser(form.page())));
  await expect(form.getByRole('alert')).toHaveCount(0);
  if (mode === 'Two-line mode') {
    await expectTwoLineFilled(form, { debit: undefined, credit: undefined, amount: '' });
  } else {
    await expect(accountTicks(form, 'Debit')).toBeVisible();
    await expect(lineGroups(form, ...extra)).toHaveCount(0);
    await expect(accountTicks(form, 'Debit').getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(accountTicks(form, 'Credit').getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expectTotalsAtZero(form);
  }
  await expect(resetButton(form)).toBeDisabled();
}

async function expectTotalsAtZero(form: Locator): Promise<void> {
  for (const figure of ['debit-total', 'credit-total', 'difference']) {
    await expect(form.getByTestId(figure)).toHaveText(amountShown('0'));
  }
  await expect(fillButton(form)).toBeDisabled();
}

export async function typeLines(form: Locator, mode: EntryFormMode, amount: string): Promise<void> {
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', 'Cash').check();
    await form.getByLabel('Amount').fill(amount);
    return;
  }
  await addLine(form, { side: 'Debit', account: 'Food', amount });
  await addLine(form, { side: 'Credit', account: 'Cash', amount });
}

export async function addEntryOnPastDay(form: Locator, mode: EntryFormMode): Promise<void> {
  const day = await dayInBrowser(form.page(), -3);
  const memo = memoOf('Past day');
  await fillHeading(form, { day, memo });
  await typeLines(form, mode, '500');
  await submit(form);
  await expect(listedEntry(form.page(), memo)).toHaveCount(1);
  await expect(memoField(form)).toHaveValue('');
  await expect(dateField(form)).toHaveValue(shownDay(day));
}

const OFFERED_TITLE = 'Offered title';

export async function openFormOfferingATitle(page: Page, mode: EntryFormMode): Promise<Locator> {
  await postEntries(page, [titled(OFFERED_TITLE, memoOf('Offers a Title'))]);
  const form = await openEntryForm(page, mode);
  await openTitleField(titleField(form));
  await expectOffered(page, [OFFERED_TITLE]);
  await page.keyboard.press('Escape');
  await expect(titleList(page)).toBeHidden();
  return form;
}

export async function expectFocusInDescriptionWithNoList(form: Locator): Promise<void> {
  await expect(titleField(form)).toBeFocused();
  await expect(titleField(form)).toHaveAttribute('aria-expanded', 'false');
  await expect(titleList(form.page())).toBeHidden();
}

export async function typeSomething(form: Locator): Promise<void> {
  await memoField(form).fill('Typed before the reset');
}
