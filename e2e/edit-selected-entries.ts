import { expect, type Locator, type Page } from '@playwright/test';
import { escaped, type Heading, type MultiLineEntry } from './entries';
import { type Surface } from './entry-surfaces';
import { actions, entryNoun, selectByMemo } from './select-entries';

const entriesOf = (count: number): string => `${String(count)} ${entryNoun(count)}`;

export const bulkEdit = (page: Page, count: number): Locator =>
  actions(page).getByRole('button', {
    name: `Edit ${String(count)} selected ${entryNoun(count)}`,
    exact: true,
  });

export const bulkEditDialog = (page: Page, count: number): Locator =>
  page.getByRole('dialog', { name: `Edit ${entriesOf(count)}`, exact: true });

export const anyBulkEditDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: /^Edit \d+ entr(y|ies)$/ });

export async function openBulkEdit(page: Page, count: number): Promise<Locator> {
  await bulkEdit(page, count).click();
  const dialog = bulkEditDialog(page, count);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function selectAndEdit(page: Page, surface: Surface, headings: readonly Heading[]): Promise<Locator> {
  await selectByMemo(page, surface, headings);
  return openBulkEdit(page, headings.length);
}

export type TextRow = 'description' | 'memo';

const LABEL: Readonly<Record<TextRow, string>> = { description: 'Description', memo: 'Memo' };

const button = (scope: Locator, name: string): Locator => scope.getByRole('button', { name, exact: true });

export const rowButton = (
  dialog: Locator,
  name: 'Change date' | 'Change description' | 'Change memo' | 'Replace an account',
): Locator => button(dialog, name);

export const leaveButton = (
  dialog: Locator,
  what: 'date' | 'description' | 'memo' | 'accounts',
): Locator => button(dialog, `Leave ${what} unchanged`);

export const dayBox = (dialog: Locator): Locator => dialog.getByRole('textbox', { name: 'Date', exact: true });

export const textBox = (dialog: Locator, row: TextRow): Locator =>
  dialog.getByRole('textbox', { name: LABEL[row], exact: true });

export const setRadio = (dialog: Locator, row: TextRow): Locator =>
  dialog.getByRole('radio', { name: `Set ${row}`, exact: true });

export const clearRadio = (dialog: Locator, row: TextRow): Locator =>
  dialog.getByRole('radio', { name: `Clear ${row}`, exact: true });

export const replacedAccounts = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', { name: 'Current account', exact: true });

export const replaceable = (dialog: Locator, account: string, count: number): Locator =>
  replacedAccounts(dialog).getByRole('radio', { name: `${account}, ${entriesOf(count)}`, exact: true });

export const replacementBox = (dialog: Locator): Locator => dialog.getByRole('combobox', { name: 'Replacement account', exact: true });

export const offeredReplacement = (dialog: Locator, account: string): Locator =>
  dialog.page().getByRole('option', { name: new RegExp(`^${escaped(account)}(, |$)`) });

export const saveButton = (dialog: Locator): Locator => button(dialog, 'Save');

export async function changeDay(dialog: Locator, day: string): Promise<void> {
  await rowButton(dialog, 'Change date').click();
  await dayBox(dialog).fill(day);
}

export async function setText(dialog: Locator, row: TextRow, text: string): Promise<void> {
  await rowButton(dialog, `Change ${row}`).click();
  await setRadio(dialog, row).check();
  await textBox(dialog, row).fill(text);
}

export async function clearText(dialog: Locator, row: TextRow): Promise<void> {
  await rowButton(dialog, `Change ${row}`).click();
  await clearRadio(dialog, row).check();
}

export async function chooseReplacement(dialog: Locator, account: string): Promise<void> {
  await replacementBox(dialog).click();
  await replacementBox(dialog).fill(account);
  await offeredReplacement(dialog, account).click();
  await expect(replacementBox(dialog)).toHaveValue(account);
}

export async function replaceAccount(dialog: Locator, from: string, count: number, to: string): Promise<void> {
  await rowButton(dialog, 'Replace an account').click();
  await replaceable(dialog, from, count).check();
  await chooseReplacement(dialog, to);
}

const shownText = (dialog: Locator, text: string): Locator =>
  dialog.getByText(text, { exact: true }).filter({ visible: true }).first();

export const willChange = (dialog: Locator, changing: number, selected: number): Locator =>
  shownText(dialog, `${String(changing)} of ${entriesOf(selected)} will change`);

export const nothingWillChange = (dialog: Locator): Locator => shownText(dialog, 'No entries will change');

export const changedCount = (count: number): RegExp => {
  const counted = `(?<!\\d)${entriesOf(count)}`;
  return new RegExp(`${counted} (changed|edited|updated)|(changed|edited|updated) ${counted}`, 'i');
};

const refusalSaying = (dialog: Locator, text: string | RegExp): Locator =>
  dialog.getByRole('alert').filter({ hasText: text });

export async function expectRefusalSaying(dialog: Locator, ...texts: readonly (string | RegExp)[]): Promise<void> {
  for (const text of texts) await expect(refusalSaying(dialog, text)).not.toHaveCount(0);
}

export async function expectRefusalOmitting(dialog: Locator, ...texts: readonly string[]): Promise<void> {
  for (const text of texts) await expect(refusalSaying(dialog, text)).toHaveCount(0);
}

export async function inSecondPage(page: Page, act: (other: Page) => Promise<void>): Promise<void> {
  const other = await page.context().newPage();
  await other.goto('/entries');
  await act(other);
  await other.close();
}

export const onBothSidesAlready = (heading: Heading): MultiLineEntry => ({
  ...heading,
  lines: [
    { side: 'Debit', account: 'Cash', amount: '300' },
    { side: 'Debit', account: 'Food', amount: '700' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ],
});
