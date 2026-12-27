import { expect, type Locator, type Page } from '@playwright/test';
import { dayInBrowser } from './accounts';
import { shownDay } from './day-input';
import { fillButton } from './difference-fill';
import {
  accountTicks,
  amountShown,
  dateField,
  lineGroups,
  openEntryForm,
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

export async function expectTotalsAtZero(form: Locator): Promise<void> {
  for (const figure of ['debit-total', 'credit-total', 'difference']) {
    await expect(form.getByTestId(figure)).toHaveText(amountShown('0'));
  }
  await expect(fillButton(form)).toBeDisabled();
}

export async function expectFocusInDescriptionWithNoList(form: Locator): Promise<void> {
  await expect(titleField(form)).toBeFocused();
  await expect(titleField(form)).toHaveAttribute('aria-expanded', 'false');
  await expect(titleList(form.page())).toBeHidden();
}

export async function typeSomething(form: Locator): Promise<void> {
  await memoField(form).fill('Typed before the reset');
}
