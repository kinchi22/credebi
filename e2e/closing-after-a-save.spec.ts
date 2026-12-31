import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addedConfirmation,
  addGroup,
  BOOKS_OPEN,
  confirmDelete,
  descriptionField,
  editAccount,
  grip,
  nameField,
  openAdd,
  openDelete,
  openEdit,
  openSettings,
  pressSave,
  row,
  showSettings,
  type Kind,
} from './accounts';
import { ADD_ANOTHER_NAME } from './dialog';
import { openEntryForm } from './entries';
import {
  addTemplateButton,
  deleteTemplateDialog,
  openList,
  OUT_OF_DATE,
  pressRowMenu,
  saveTemplates,
  templateRow,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { connect, test } from './oauth';
import { answeredServerAction, SETTINGS_PATH } from './routes';
import { injectFaults } from './section-faults';
import { sectionError } from './section-states';
import {
  connectionItems,
  connectionsSection,
  revokeButton,
  revokeConnectionButton,
  revokeDialog,
} from './settings';
import { signIn } from './session';
import { waitFrames } from './viewport';

const FRAMES_FOR_THE_PAGE_TO_TAKE_AN_ANSWER = 30;

async function pressAndAwaitAnswer(page: Page, press: () => Promise<void>): Promise<void> {
  const answered = answeredServerAction(page);
  await press();
  await answered;
  await waitFrames(page, FRAMES_FOR_THE_PAGE_TO_TAKE_AN_ANSWER);
}

async function expectBusySaving(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^Saving/ })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeDisabled();
  await dialog.page().keyboard.press('Escape');
  await expect(dialog).toBeVisible();
}

async function expectBusyConfirming(dialog: Locator, confirming: RegExp): Promise<void> {
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: confirming })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  await dialog.page().keyboard.press('Escape');
  await expect(dialog).toBeVisible();
}

const assets = (page: Page): Locator => accountType(page, 'Assets');

const rowOf = (page: Page, name: string): Locator => row(assets(page), name);

const unique = (label: string): string => `${label} ${randomUUID().slice(0, 8)}`;

const ADDED: readonly (readonly [kind: Kind, noun: string])[] = [
  ['account', 'Account'],
  ['group', 'Account group'],
];

for (const [kind, noun] of ADDED) {
  test(`keeps the dialog that adds an ${noun} open and busy until the Chart shows it`, async ({ page }) => {
    await openSettings(page);
    const name = unique('Added');
    const dialog = await openAdd(page, 'Assets', kind);
    await nameField(dialog).fill(name);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });

    await pressAndAwaitAnswer(page, () => pressSave(dialog));

    await expectBusySaving(dialog);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    await expect(grip(assets(page), name)).toBeVisible();
    await expect(assets(page).getByRole('button', { name: `Add ${kind}`, exact: true })).toBeFocused();
  });
}

const EDITED: readonly (readonly [kind: Kind, noun: string, add: typeof addAccount | typeof addGroup])[] = [
  ['account', 'Account', addAccount],
  ['group', 'Account group', addGroup],
];

for (const [kind, noun, add] of EDITED) {
  test(`keeps the dialog that edits an ${noun} open and busy until the Chart shows the change, and reopens it on the saved values`, async ({ page }) => {
    await signIn(page);
    const name = unique('Before');
    const renamed = unique('After');
    const description = unique('Description');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openEdit(page, 'Assets', name, kind);
    await nameField(dialog).fill(renamed);
    await descriptionField(dialog).fill(description);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });

    await pressAndAwaitAnswer(page, () => pressSave(dialog));

    await expectBusySaving(dialog);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    await expect(grip(assets(page), renamed)).toBeVisible();
    await expect(rowOf(page, renamed).getByRole('button', { name: 'Edit', exact: true }).first()).toBeFocused();
    const reopened = await openEdit(page, 'Assets', renamed, kind);
    await expect(nameField(reopened)).toHaveValue(renamed);
    await expect(descriptionField(reopened)).toHaveValue(description);
  });
}

test('keeps a saved Description when the Account is edited again as soon as its dialog closes', async ({ page }) => {
  await signIn(page);
  const name = unique('Before');
  const renamed = unique('After');
  const description = unique('Description');
  await addAccount(page, 'Assets', { name });
  await showSettings(page);
  await editAccount(page, 'Assets', name, { description });

  const again = await openEdit(page, 'Assets', name);
  await expect(descriptionField(again)).toHaveValue(description);
  await nameField(again).fill(renamed);
  await pressSave(again);

  await expect(again).toBeHidden();
  await expect(grip(assets(page), renamed)).toBeVisible();
  await showSettings(page);
  const saved = await openEdit(page, 'Assets', renamed);
  await expect(descriptionField(saved)).toHaveValue(description);
});

test('confirms an Account added with Add another once the Chart shows it', async ({ page }) => {
  await openSettings(page);
  const name = unique('Added');
  const dialog = await openAdd(page, 'Assets', 'account');
  await nameField(dialog).fill(name);
  const addAnother = dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true });
  await addAnother.check();
  const faults = await injectFaults(page, { 'settings.accounts': 'hold' });

  await pressAndAwaitAnswer(page, () => pressSave(dialog));

  await expectBusySaving(dialog);
  await expect(addAnother).toBeDisabled();
  await expect(addedConfirmation(dialog)).toHaveCount(0);
  await faults.release('settings.accounts');
  await expect(addedConfirmation(dialog)).toContainText(name);
  await expect(grip(assets(page), name)).toBeVisible();
  await expect(nameField(dialog)).toBeFocused();
});

for (const [kind, noun, add] of EDITED) {
  test(`keeps the dialog that deletes an ${noun} open and busy until its row is gone`, async ({ page }) => {
    await signIn(page);
    const name = unique('Doomed');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openDelete(page, 'Assets', name, kind);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });

    await pressAndAwaitAnswer(page, () => confirmDelete(dialog));

    await expectBusyConfirming(dialog, /^Deleting/);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    await expect(grip(assets(page), name)).toHaveCount(0);
  });
}

async function openListedTemplate(page: Page): Promise<{ readonly list: Locator; readonly title: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  const title = uniqueTitle('Doomed');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
  const list = await openList(page);
  await expect(templateRow(list, title)).toBeVisible();
  return { list, title };
}

async function askToDeleteTemplate(page: Page, list: Locator, title: string): Promise<Locator> {
  await pressRowMenu(list, title, 'Delete');
  const dialog = deleteTemplateDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('keeps the dialog that deletes a Frequent entry open and busy until its row is gone, then focuses Add', async ({ page }) => {
  const { list, title } = await openListedTemplate(page);
  const dialog = await askToDeleteTemplate(page, list, title);
  const faults = await injectFaults(page, { 'entries.form': 'hold' });

  await pressAndAwaitAnswer(page, () => confirmDelete(dialog));

  await expectBusyConfirming(dialog, /^Deleting/);
  await faults.release('entries.form');
  await expect(dialog).toBeHidden();
  await expect(templateRow(list, title)).toHaveCount(0);
  await expect(addTemplateButton(list)).toBeFocused();
});

test('keeps the dialog that revokes a Connection open and busy until the Connection is gone', async ({ page, request, client }) => {
  await signIn(page);
  await connect(page, request, client);
  await page.goto(SETTINGS_PATH);
  const item = connectionItems(page, client.name);
  await revokeConnectionButton(item, client.name).click();
  const dialog = revokeDialog(page);
  await expect(dialog).toBeVisible();
  const faults = await injectFaults(page, { 'settings.connections': 'hold' });

  await pressAndAwaitAnswer(page, () => revokeButton(dialog).click());

  await expectBusyConfirming(dialog, /^Revoking/);
  await faults.release('settings.connections');
  await expect(dialog).toBeHidden();
  await expect(connectionsSection(page)).toBeVisible();
  await expect(item).toHaveCount(0);
});

test('closes the dialog that edits an Account when the read after saving fails, and says so', async ({ page }) => {
  await signIn(page);
  const name = unique('Before');
  await addAccount(page, 'Assets', { name });
  await showSettings(page);
  const dialog = await openEdit(page, 'Assets', name);
  await nameField(dialog).fill(unique('After'));
  await injectFaults(page, { 'settings.accounts': 'fail' });

  await pressSave(dialog);

  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('closes the dialog that deletes an Account when the read after deleting fails, and says so', async ({ page }) => {
  await signIn(page);
  const name = unique('Doomed');
  await addAccount(page, 'Assets', { name });
  await showSettings(page);
  const dialog = await openDelete(page, 'Assets', name);
  await injectFaults(page, { 'settings.accounts': 'fail' });

  await confirmDelete(dialog);

  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('closes the dialog that deletes a Frequent entry when the read after deleting fails, and the list says so', async ({ page }) => {
  const { list, title } = await openListedTemplate(page);
  const dialog = await askToDeleteTemplate(page, list, title);
  await injectFaults(page, { 'entries.form': 'fail' });

  await confirmDelete(dialog);

  await expect(list.getByRole('alert').filter({ hasText: OUT_OF_DATE })).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('closes the dialog that revokes a Connection when the read after revoking fails, and says so', async ({ page, request, client }) => {
  await signIn(page);
  await connect(page, request, client);
  await page.goto(SETTINGS_PATH);
  await revokeConnectionButton(connectionItems(page, client.name), client.name).click();
  const dialog = revokeDialog(page);
  await expect(dialog).toBeVisible();
  await injectFaults(page, { 'settings.connections': 'fail' });

  await revokeButton(dialog).click();

  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
});
