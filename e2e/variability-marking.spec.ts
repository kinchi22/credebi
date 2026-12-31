import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountsSection,
  accountType,
  activeFrom,
  activeUntil,
  addedConfirmation,
  addAccount,
  addGroup,
  BOOKS_OPEN,
  boxOf,
  chosenGroup,
  descriptionField,
  groupField,
  nameField,
  NO_GROUP,
  openAdd,
  openEdit,
  openEditIn,
  openSettings,
  pressSave,
  row,
  save,
  showSettings,
} from './accounts';
import {
  CHANGED_ACCOUNT_PHRASE,
  closeDialog,
  discardChanges,
  discardDialog,
  keepEditingButton,
  NEW_ACCOUNT_PHRASE,
  ADD_ANOTHER_NAME,
} from './dialog';
import { FIXED_EXPLANATION, openHelpTip } from './help-tip';
import { chooseLanguageAtSettings } from './language';
import { signIn } from './session';
import { addFixed, anyFixedCheckbox, expectIcon, fixedCheckbox, fixedMark, type MarkedType } from './variability';

const MARKED: readonly (readonly [type: MarkedType, initial: string])[] = [
  ['Expenses', 'Food'],
  ['Revenue', 'Salary'],
];

async function close(dialog: Locator): Promise<void> {
  await closeDialog(dialog);
  await expect(dialog).toBeHidden();
}

async function expectMarkedOnEdit(page: Page, type: MarkedType, name: string): Promise<void> {
  const dialog = await openEdit(page, type, name);
  await expect(fixedCheckbox(dialog, type), `${name} is fixed`).toBeChecked();
  await close(dialog);
}

test('offers an unchecked Fixed expense or Fixed revenue checkbox below Group, with the anchor icon, on adding a revenue or expense Account', async ({ page }) => {
  await openSettings(page);

  for (const [type] of MARKED) {
    const dialog = await openAdd(page, type, 'account');
    const checkbox = fixedCheckbox(dialog, type);
    await expect(checkbox).not.toBeChecked();
    const box = await boxOf(checkbox, 'the checkbox');
    const group = await boxOf(groupField(dialog), 'Group');
    const from = await boxOf(activeFrom(dialog), 'Active from');
    expect(box.y, 'the checkbox is below Group').toBeGreaterThanOrEqual(group.y + group.height);
    expect(box.y + box.height, 'the checkbox is above the Active period').toBeLessThanOrEqual(from.y);
    const mark = await expectIcon(dialog);
    const markBox = await boxOf(mark, 'the anchor icon');
    expect(markBox.x, 'the icon follows the checkbox').toBeGreaterThanOrEqual(box.x + box.width);
    await close(dialog);
  }
});

test('explains in a Help tip beside the checkbox when to choose fixed and that past periods change too', async ({ page }) => {
  await openSettings(page);

  for (const [type] of MARKED) {
    const dialog = await openAdd(page, type, 'account');
    const tip = dialog.getByRole('button', { name: /^About / });
    await expect(tip).toBeVisible();
    const checkbox = await boxOf(fixedCheckbox(dialog, type), 'the checkbox');
    const button = await boxOf(tip, 'the Help tip');
    expect(Math.abs(button.y + button.height / 2 - (checkbox.y + checkbox.height / 2))).toBeLessThanOrEqual(6);
    await openHelpTip(tip, FIXED_EXPLANATION);
    await expect(dialog.getByText(/past/i)).toBeVisible();
    await tip.click();
    await close(dialog);
  }
});

for (const [language, about, script] of [
  ['ko', /\uC124\uBA85$/, /[\uAC00-\uD7A3]/],
  ['ja', /\u306B\u3064\u3044\u3066$/, /[\u3041-\u30FF\u4E00-\u9FFF]/],
] as const) {
  test(`explains the checkbox in a Help tip worded in ${language}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await chooseLanguageAtSettings(page, language);

    for (const [type, name] of MARKED) {
      const dialog = await openEditIn(page, language, type, name, 'account');
      await expect(fixedCheckbox(dialog, type, language)).toBeVisible();
      const tip = dialog.getByRole('button', { name: about });
      await tip.click();
      await expect(tip).toHaveAttribute('aria-expanded', 'true');
      const explanation = dialog.getByRole('status').filter({ hasText: script });
      await expect(explanation.getByText(script)).toBeVisible();
      await expect(explanation).not.toContainText(/month|past/i);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });
}

test('offers no such checkbox for an asset, liability or equity Account or for an Account group', async ({ page }) => {
  test.slow();
  await openSettings(page);
  const offered = await openAdd(page, 'Expenses', 'account');
  await expect(fixedCheckbox(offered, 'Expenses')).toBeVisible();
  await close(offered);

  for (const type of ['Assets', 'Liabilities', 'Equity'] as const) {
    const dialog = await openAdd(page, type, 'account');
    await expect(nameField(dialog)).toBeVisible();
    await expect(anyFixedCheckbox(dialog)).toHaveCount(0);
    await expect(fixedMark(dialog)).toHaveCount(0);
    await close(dialog);
  }
  for (const [type, name] of [
    ['Assets', 'Cash'],
    ['Liabilities', 'Credit card payable'],
    ['Equity', 'Opening balance equity'],
  ] as const) {
    const dialog = await openEdit(page, type, name);
    await expect(nameField(dialog)).toHaveValue(name);
    await expect(anyFixedCheckbox(dialog)).toHaveCount(0);
    await close(dialog);
  }
  for (const type of ['Assets', 'Liabilities', 'Equity', 'Revenue', 'Expenses'] as const) {
    const dialog = await openAdd(page, type, 'group');
    await expect(nameField(dialog)).toBeVisible();
    await expect(anyFixedCheckbox(dialog)).toHaveCount(0);
    await close(dialog);
  }
  const group = await openEdit(page, 'Expenses', 'Living expenses', 'group');
  await expect(nameField(group)).toHaveValue('Living expenses');
  await expect(anyFixedCheckbox(group)).toHaveCount(0);
});

for (const [type, name] of MARKED) {
  test(`shows on editing ${name} what it is, variable at first, and saves it as fixed or variable`, async ({ page }) => {
    await openSettings(page);

    for (const fixed of [true, false]) {
      const dialog = await openEdit(page, type, name);
      await expect(fixedCheckbox(dialog, type)).toBeChecked({ checked: !fixed });
      await fixedCheckbox(dialog, type).setChecked(fixed);
      await save(dialog);
      const again = await openEdit(page, type, name);
      await expect(fixedCheckbox(again, type)).toBeChecked({ checked: fixed });
      await close(again);
    }
  });
}

test('keeps the checkbox as it was while Add another adds a run of fixed Accounts', async ({ page }) => {
  await openSettings(page);
  const dialog = await openAdd(page, 'Expenses', 'account');
  await dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true }).check();
  await fixedCheckbox(dialog, 'Expenses').check();

  for (const name of ['Rent', 'Insurance']) {
    await nameField(dialog).fill(name);
    await pressSave(dialog);
    await expect(addedConfirmation(dialog)).toHaveText(`${name} was added.`);
    await expect(nameField(dialog)).toHaveValue('');
    await expect(fixedCheckbox(dialog, 'Expenses')).toBeChecked();
  }
  await close(dialog);

  for (const name of ['Rent', 'Insurance']) {
    await expectMarkedOnEdit(page, 'Expenses', name);
  }
});

test('asks Discard unsaved changes? when the checkbox alone was changed on add', async ({ page }) => {
  await openSettings(page);
  const unchanged = await openAdd(page, 'Expenses', 'account');
  await fixedCheckbox(unchanged, 'Expenses').check();
  await fixedCheckbox(unchanged, 'Expenses').uncheck();
  await close(unchanged);
  await expect(discardDialog(page)).toBeHidden();

  const dialog = await openAdd(page, 'Expenses', 'account');
  await fixedCheckbox(dialog, 'Expenses').check();
  await closeDialog(dialog);

  await expect(discardDialog(page)).toContainText(NEW_ACCOUNT_PHRASE);
  await keepEditingButton(page).click();
  await expect(fixedCheckbox(dialog, 'Expenses')).toBeChecked();
  await closeDialog(dialog);
  await discardChanges(dialog);
});

test('asks Discard unsaved changes? when the checkbox alone was changed on edit, and Discard leaves the Account as it was', async ({ page }) => {
  await openSettings(page);
  const dialog = await openEdit(page, 'Revenue', 'Salary');
  await fixedCheckbox(dialog, 'Revenue').check();
  await closeDialog(dialog);

  await expect(discardDialog(page)).toContainText(CHANGED_ACCOUNT_PHRASE);
  await discardChanges(dialog);

  const again = await openEdit(page, 'Revenue', 'Salary');
  await expect(fixedCheckbox(again, 'Revenue')).not.toBeChecked();
});

test('keeps an Account fixed through a change of name, of Account group and of Active period', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addGroup(page, 'Expenses', { name: 'Housing' });
  await addFixed(page, 'Expenses', 'Rent');
  await addAccount(page, 'Expenses', { name: 'Snacks', activeFrom: BOOKS_OPEN });
  await showSettings(page);
  await expectMarkedOnEdit(page, 'Expenses', 'Rent');

  const changes: readonly (readonly [name: string, change: (dialog: Locator) => Promise<void>])[] = [
    ['Flat', (dialog) => nameField(dialog).fill('Flat')],
    ['Flat', (dialog) => descriptionField(dialog).fill('Monthly')],
    ['Flat', async (dialog) => {
      await groupField(dialog).selectOption({ label: 'Housing' });
    }],
    ['Flat', async (dialog) => {
      await groupField(dialog).selectOption({ label: NO_GROUP });
    }],
    ['Flat', (dialog) => activeUntil(dialog).fill('2099-12-31')],
    ['Flat', (dialog) => activeFrom(dialog).fill('2001-01-01')],
  ];
  let current = 'Rent';
  for (const [name, change] of changes) {
    const dialog = await openEdit(page, 'Expenses', current);
    await change(dialog);
    await save(dialog);
    current = name;
    await expectMarkedOnEdit(page, 'Expenses', current);
  }

  const moved = await openEdit(page, 'Expenses', 'Flat');
  await expect(chosenGroup(moved)).toHaveText(NO_GROUP);
  await close(moved);
  await expect(accountsSection(page)).toBeVisible();
  await expect(fixedMark(row(accountType(page, 'Expenses'), 'Snacks'))).toHaveCount(0);
});
