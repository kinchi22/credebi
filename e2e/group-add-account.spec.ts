import { expect, test, type Locator } from '@playwright/test';
import {
  accountType,
  addAccount,
  addGroup,
  addToGroupButton,
  boxOf,
  groupField,
  headingRow,
  pressSave,
  accountsSection,
  chosenGroup,
  dayInBrowser,
  drag,
  expectInGroup,
  expectOrder,
  grip,
  nameField,
  NO_GROUP,
  openAdd,
  openAddToGroup,
  save,
  showEndedAccounts,
  showSettings,
} from './accounts';
import {
  clickScrim,
  closeDialog,
  closeDiscarding,
  discardDialog,
  keepEditing,
  NEW_ACCOUNT_PHRASE,
  ADD_ACCOUNT_NAME,
  ADD_ANOTHER_NAME,
} from './dialog';
import { initialNames } from './initial-chart';
import { chooseLanguageAtSettings, type Language } from './language';
import { holdServerActions, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { expectNoSidewaysScroll, PHONE } from './viewport';

const ASSETS = initialNames('Assets');

const CARD = 'Credit card payable';

const addAnother = (dialog: Locator): Locator =>
  dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true });

test('opens Add account for the Account type of the group, with the group chosen and focus on Name, and lists the saved Account in that group after a reload', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Liabilities', { name: 'Cards' });
  await addGroup(page, 'Assets', { name: 'Bank' });
  await addAccount(page, 'Liabilities', { name: 'Visa', group: 'Cards' });
  await showSettings(page);

  const dialog = await openAddToGroup(page, 'Liabilities', 'Cards');
  await expect(dialog.getByText('Liabilities', { exact: true })).toBeVisible();
  await expect(chosenGroup(dialog)).toHaveText('Cards');
  await expect(nameField(dialog)).toBeFocused();
  await nameField(dialog).fill('Mastercard');
  await save(dialog);

  const liabilities = accountType(page, 'Liabilities');
  await expectOrder(liabilities, [CARD, 'Cards', 'Visa', 'Mastercard']);
  await page.reload();
  await expectOrder(liabilities, [CARD, 'Cards', 'Visa', 'Mastercard']);
  await expectInGroup(page, 'Liabilities', 'Mastercard', 'Cards');
});

test('opens Add account on an empty Account group, and the saved Account is in the group after a reload', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await showSettings(page);

  const dialog = await openAddToGroup(page, 'Assets', 'Bank');
  await expect(chosenGroup(dialog)).toHaveText('Bank');
  await nameField(dialog).fill('ABC Bank');
  await save(dialog);

  await page.reload();
  await expectOrder(accountType(page, 'Assets'), [...ASSETS, 'Bank', 'ABC Bank']);
  await expectInGroup(page, 'Assets', 'ABC Bank', 'Bank');
});

test('opens Add account on an Account group whose Accounts are all ended and hidden, and the saved Account is in the group after a reload', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Old bank' });
  await addAccount(page, 'Assets', {
    name: 'Closed account',
    group: 'Old bank',
    activeFrom: await dayInBrowser(page, -30),
    activeUntil: await dayInBrowser(page, -1),
  });
  await showSettings(page);
  const assets = accountType(page, 'Assets');
  await expectOrder(assets, [...ASSETS, 'Old bank']);

  const dialog = await openAddToGroup(page, 'Assets', 'Old bank');
  await expect(chosenGroup(dialog)).toHaveText('Old bank');
  await nameField(dialog).fill('New account');
  await save(dialog);

  await page.reload();
  await expectOrder(assets, [...ASSETS, 'Old bank', 'New account']);
  await expectInGroup(page, 'Assets', 'New account', 'Old bank');
  await showEndedAccounts(page).check();
  await expectOrder(assets, [...ASSETS, 'Old bank', 'Closed account', 'New account']);
});

test('lets the chosen group be changed to another group or to No group before saving, and the Account lands there', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await addGroup(page, 'Assets', { name: 'Savings' });
  await showSettings(page);

  const toOther = await openAddToGroup(page, 'Assets', 'Bank');
  await nameField(toOther).fill('Piggy');
  await groupField(toOther).selectOption({ label: 'Savings' });
  await save(toOther);

  const toNone = await openAddToGroup(page, 'Assets', 'Bank');
  await nameField(toNone).fill('Wallet');
  await groupField(toNone).selectOption({ label: NO_GROUP });
  await save(toNone);

  await page.reload();
  await expectOrder(accountType(page, 'Assets'), [...ASSETS, 'Bank', 'Savings', 'Piggy', 'Wallet']);
  await expectInGroup(page, 'Assets', 'Piggy', 'Savings');
  await expectInGroup(page, 'Assets', 'Wallet', NO_GROUP);
});

test('closes the untouched dialog at once with focus back on the button pressed, whichever way it is closed', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await showSettings(page);
  const button = addToGroupButton(page, 'Assets', 'Bank');

  const byClose = await openAddToGroup(page, 'Assets', 'Bank');
  await closeDialog(byClose);
  await expect(byClose).toBeHidden();
  await expect(button).toBeFocused();

  const byEscape = await openAddToGroup(page, 'Assets', 'Bank');
  await page.keyboard.press('Escape');
  await expect(byEscape).toBeHidden();
  await expect(button).toBeFocused();

  const byScrim = await openAddToGroup(page, 'Assets', 'Bank');
  await clickScrim(page);
  await expect(byScrim).toBeHidden();
  await expect(button).toBeFocused();
  await expect(discardDialog(page)).toHaveCount(0);
});

test('asks Discard unsaved changes? when the dialog is closed after a change, a change of group alone included, and saves nothing on Discard', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await addGroup(page, 'Assets', { name: 'Savings' });
  await showSettings(page);

  const byGroup = await openAddToGroup(page, 'Assets', 'Bank');
  await groupField(byGroup).selectOption({ label: 'Savings' });
  await closeDialog(byGroup);
  await expect(discardDialog(page)).toBeVisible();
  await expect(discardDialog(page)).toContainText(NEW_ACCOUNT_PHRASE);
  await keepEditing(byGroup, groupField(byGroup), await groupField(byGroup).inputValue());
  await expect(chosenGroup(byGroup)).toHaveText('Savings');
  await closeDiscarding(byGroup);

  const byName = await openAddToGroup(page, 'Assets', 'Bank');
  await nameField(byName).fill('Draft');
  await closeDiscarding(byName);

  await page.reload();
  await expectOrder(accountType(page, 'Assets'), [...ASSETS, 'Bank', 'Savings']);
});

test('keeps the group across saves while Add another is checked', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Liabilities', { name: 'Cards' });
  await showSettings(page);

  const dialog = await openAddToGroup(page, 'Liabilities', 'Cards');
  await addAnother(dialog).check();
  for (const name of ['Visa', 'Mastercard']) {
    await nameField(dialog).fill(name);
    await pressSave(dialog);
    await expect(dialog.getByRole('status')).toHaveText(`${name} was added.`);
    await expect(chosenGroup(dialog)).toHaveText('Cards');
  }
  await closeDialog(dialog);
  await expect(dialog).toBeHidden();

  await page.reload();
  await expectOrder(accountType(page, 'Liabilities'), [CARD, 'Cards', 'Visa', 'Mastercard']);
  await expectInGroup(page, 'Liabilities', 'Visa', 'Cards');
  await expectInGroup(page, 'Liabilities', 'Mastercard', 'Cards');
});

for (const key of ['Enter', 'Space'] as const) {
  test(`opens the dialog by ${key} with the button focused`, async ({ page }) => {
    await signIn(page);
    await addGroup(page, 'Assets', { name: 'Bank' });
    await showSettings(page);

    const button = addToGroupButton(page, 'Assets', 'Bank');
    await grip(accountType(page, 'Assets'), 'Bank').focus();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press(key);

    const dialog = page.getByRole('dialog', { name: ADD_ACCOUNT_NAME, exact: true });
    await expect(dialog).toBeVisible();
    await expect(chosenGroup(dialog)).toHaveText('Bank');
    await expect(nameField(dialog)).toBeFocused();
  });
}

test('keeps the add button, Edit and Delete on one line within the heading row of a group with a long name at 390px, with no sideways scroll', async ({ page }) => {
  const group = 'M'.repeat(40);
  await signIn(page);
  await addGroup(page, 'Assets', { name: group });
  await page.setViewportSize(PHONE);
  await showSettings(page);

  const assets = accountType(page, 'Assets');
  const heading = headingRow(assets, group);
  const headingBox = await boxOf(heading, 'the heading row');
  const [first, ...rest] = await Promise.all(
    [
      addToGroupButton(page, 'Assets', group),
      heading.getByRole('button', { name: 'Edit', exact: true }),
      heading.getByRole('button', { name: 'Delete', exact: true }),
    ].map((control) => boxOf(control, 'a button of the heading row')),
  );
  const line = first === undefined ? Number.NaN : first.y + first.height / 2;
  for (const box of first === undefined ? rest : [first, ...rest]) {
    expect(box.x).toBeGreaterThanOrEqual(headingBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(headingBox.x + headingBox.width);
    expect(Math.abs(box.y + box.height / 2 - line)).toBeLessThan(box.height / 2);
  }
  await expectNoSidewaysScroll(page);
});

for (const language of ['ko', 'ja'] as const satisfies readonly Language[]) {
  test(`names the add button in ${language} and opens the dialog with the group chosen`, async ({ page }) => {
    await signIn(page);
    await addGroup(page, 'Assets', { name: 'Bank' });
    await chooseLanguageAtSettings(page, language);

    const button = addToGroupButton(page, 'Assets', 'Bank', language);
    await expect(button).toBeVisible();
    await button.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(chosenGroup(dialog, language)).toHaveText('Bank');
  });
}

test('names the add button in English as Add account to the group', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await showSettings(page);

  await expect(addToGroupButton(page, 'Assets', 'Bank')).toHaveAccessibleName('Add account to Bank');
});

test('disables the add button while a move is being saved, and enables it once it is saved', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Liabilities', { name: 'Cards' });
  await addAccount(page, 'Liabilities', { name: 'Wallet' });
  await showSettings(page);
  const liabilities = accountType(page, 'Liabilities');
  const button = addToGroupButton(page, 'Liabilities', 'Cards');
  await expect(button).toBeEnabled();

  const saving = await holdServerActions(page, SETTINGS_PATH);
  try {
    await drag(page, grip(liabilities, 'Wallet'), grip(liabilities, CARD));
    await expect(accountsSection(page)).toHaveAttribute('aria-busy', 'true');
    await expect(button).toBeDisabled();
  } finally {
    saving.release();
  }

  await expect(button).toBeEnabled();
  await expectOrder(liabilities, ['Wallet', CARD, 'Cards']);
});

test('opens Add account from the Band with No group chosen, also when Account groups exist', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Bank' });
  await showSettings(page);

  const dialog = await openAdd(page, 'Assets', 'account');
  await expect(chosenGroup(dialog)).toHaveText(NO_GROUP);
  await nameField(dialog).fill('Wallet');
  await save(dialog);

  await page.reload();
  await expectInGroup(page, 'Assets', 'Wallet', NO_GROUP);
});
