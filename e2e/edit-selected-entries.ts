import { expect, type Locator, type Page } from '@playwright/test';
import { escaped, type Heading, type MultiLineEntry } from './entries';
import { entryMemo } from './entry-density';
import { type Surface } from './entry-surfaces';
import { actions, countShown } from './select-entries';

const entriesOf = (count: number): string => `${String(count)} ${count === 1 ? 'entry' : 'entries'}`;

export const bulkEdit = (page: Page, count: number): Locator =>
  actions(page).getByRole('button', {
    name: `Edit ${String(count)} selected ${count === 1 ? 'entry' : 'entries'}`,
    exact: true,
  });

export const bulkEditDialog = (page: Page, count: number): Locator =>
  page.getByRole('dialog', { name: `Edit ${entriesOf(count)}`, exact: true });

export const anyBulkEditDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: /^Edit \d+ entr(y|ies)$/ });

export async function select(page: Page, surface: Surface, headings: readonly Heading[]): Promise<void> {
  for (const heading of headings) await entryMemo(surface.entry(page, heading), heading).click();
  await expect(countShown(page, headings.length)).toBeVisible();
}

export async function openBulkEdit(page: Page, count: number): Promise<Locator> {
  await bulkEdit(page, count).click();
  const dialog = bulkEditDialog(page, count);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function selectAndEdit(page: Page, surface: Surface, headings: readonly Heading[]): Promise<Locator> {
  await select(page, surface, headings);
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

export const toReplace = (dialog: Locator): Locator =>
  dialog.getByRole('radiogroup', { name: 'Account to replace', exact: true });

export const replaceable = (dialog: Locator, account: string, count: number): Locator =>
  toReplace(dialog).getByRole('radio', { name: `${account}, ${entriesOf(count)}`, exact: true });

export const withBox = (dialog: Locator): Locator => dialog.getByRole('combobox', { name: 'With', exact: true });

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
  await withBox(dialog).click();
  await withBox(dialog).fill(account);
  await offeredReplacement(dialog, account).click();
  await expect(withBox(dialog)).toHaveValue(account);
}

export async function replaceAccount(dialog: Locator, from: string, count: number, to: string): Promise<void> {
  await rowButton(dialog, 'Replace an account').click();
  await replaceable(dialog, from, count).check();
  await chooseReplacement(dialog, to);
}

export const willChange = (dialog: Locator, changing: number, selected: number): Locator =>
  dialog.getByText(`${String(changing)} of ${entriesOf(selected)} will change`, { exact: true });

export const nothingWillChange = (dialog: Locator): Locator =>
  dialog.getByText('No entries will change', { exact: true });

export async function save(dialog: Locator): Promise<void> {
  await saveButton(dialog).click();
  await expect(dialog).toBeHidden();
}

export const changedCount = (count: number): RegExp => {
  const counted = `(?<!\\d)${String(count)} ${count === 1 ? 'entry' : 'entries'}`;
  return new RegExp(`${counted} (changed|edited|updated)|(changed|edited|updated) ${counted}`, 'i');
};

export const refusal = (dialog: Locator): Locator => dialog.getByRole('alert');

export const named = (heading: Heading): string =>
  `${heading.day} ${heading.title === undefined || heading.title === '' ? heading.memo : heading.title}`;

export const onBothSidesAlready = (heading: Heading): MultiLineEntry => ({
  ...heading,
  lines: [
    { side: 'Debit', account: 'Cash', amount: '300' },
    { side: 'Debit', account: 'Food', amount: '700' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ],
});
