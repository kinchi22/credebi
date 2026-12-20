import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  accountsSection,
  addToGroupButton,
  drag,
  expectInGroup,
  grip,
  openAddToGroup,
  nameField,
  save,
  boxOf,
  centre,
  showSettings,
} from './accounts';
import {
  expectActionsHidden,
  expectActionsShown,
  expectDrawnOpacity,
  expectIdle,
  expectNamedWhileHidden,
  expectOnlyRevealed,
  expectRevealed,
  expectUntinted,
  everyRow,
  isFocused,
  layoutOf,
  openActionRows,
  parkPointer,
  pointAt,
  pointLeftOfGrip,
  pointOntoButtons,
  TALL,
  tabTo,
  BANK,
  SAVINGS,
  WALLET,
  type ActionRow,
  type ActionRows,
} from './account-row-actions';
import { closeDialog } from './dialog';
import { holdServerActions, SETTINGS_PATH } from './routes';
import { WIDE } from './viewport';

const REVEALING = { width: WIDE.width, height: TALL } as const;

test.use({ viewport: REVEALING, hasTouch: false });

const SUBJECTS: readonly { readonly name: string; readonly pick: (rows: ActionRows) => ActionRow }[] = [
  { name: 'an Account outside a group', pick: (rows) => rows.outside },
  { name: 'an Account in a group', pick: (rows) => rows.inGroup },
  { name: 'a group heading', pick: (rows) => rows.group },
];

const CONTROLS: readonly { readonly name: string; readonly pick: (rows: ActionRows) => readonly [ActionRow, Locator] }[] = [
  { name: 'the grip of an Account outside a group', pick: (rows) => [rows.outside, rows.outside.grip] },
  { name: 'the Edit of an Account outside a group', pick: (rows) => [rows.outside, rows.outside.edit] },
  { name: 'the Delete of an Account outside a group', pick: (rows) => [rows.outside, rows.outside.delete] },
  { name: 'the grip of an Account in a group', pick: (rows) => [rows.inGroup, rows.inGroup.grip] },
  { name: 'the Edit of an Account in a group', pick: (rows) => [rows.inGroup, rows.inGroup.edit] },
  { name: 'the Delete of an Account in a group', pick: (rows) => [rows.inGroup, rows.inGroup.delete] },
  { name: 'the grip of a group', pick: (rows) => [rows.group, rows.group.grip] },
  { name: 'the add button of a group', pick: (rows) => [rows.group, rows.group.add as Locator] },
  { name: 'the Edit of a group', pick: (rows) => [rows.group, rows.group.edit] },
  { name: 'the Delete of a group', pick: (rows) => [rows.group, rows.group.delete] },
  { name: 'the archive-box button of an ended Account', pick: (rows) => [rows.endedAccount, rows.endedAccount.ended as Locator] },
];

async function openRows(page: Page): Promise<ActionRows> {
  return openActionRows(page, REVEALING);
}

test('shows no Edit or Delete and tints no row while the pointer and focus are elsewhere', async ({ page }) => {
  const rows = await openRows(page);
  await parkPointer(page);

  for (const each of everyRow(rows)) await expectIdle(page, each);
  const actions = accountsSection(page).getByRole('button', { name: /^(?:Edit|Delete)$/ });
  const count = await actions.count();
  expect(count, 'every row keeps its Edit and Delete in the page').toBeGreaterThanOrEqual(2 * everyRow(rows).length);
  for (let index = 0; index < count; index += 1) {
    await expectDrawnOpacity(actions.nth(index), 0, `Edit or Delete number ${String(index)} is not drawn`);
  }
});

for (const { name, pick } of SUBJECTS) {
  test(`reveals and tints ${name} under the pointer alone, and keeps it so while the pointer moves onto its buttons`, async ({ page }) => {
    const rows = await openRows(page);
    const target = pick(rows);
    await parkPointer(page);

    await pointAt(page, target);
    await expectOnlyRevealed(page, rows, [target]);

    await pointOntoButtons(page, target);
    await expectOnlyRevealed(page, rows, [target]);
  });
}

test('hides a row again and removes its tint once the pointer leaves it', async ({ page }) => {
  const rows = await openRows(page);
  await pointAt(page, rows.outside);
  await expectRevealed(page, rows.outside);

  await parkPointer(page);
  await expectIdle(page, rows.outside);
});

test('moves the reveal from one row to the next as the pointer moves', async ({ page }) => {
  const rows = await openRows(page);
  await pointAt(page, rows.outside);
  await expectOnlyRevealed(page, rows, [rows.outside]);

  await pointAt(page, rows.emptyGroup);
  await expectOnlyRevealed(page, rows, [rows.emptyGroup]);
});

test('reveals an Account in a group without its group, and the group without its Accounts', async ({ page }) => {
  const rows = await openRows(page);

  await pointAt(page, rows.inGroup);
  await expectRevealed(page, rows.inGroup);
  await expectIdle(page, rows.group);

  await pointAt(page, rows.group);
  await expectRevealed(page, rows.group);
  await expectIdle(page, rows.inGroup);

  await pointOntoButtons(page, rows.group);
  await expectRevealed(page, rows.group);
  await expectIdle(page, rows.inGroup);
});

test('reveals neither an Account in a group nor its group from the tree connector before the grip', async ({ page }) => {
  const rows = await openRows(page);
  await parkPointer(page);

  await pointLeftOfGrip(page, rows.inGroup, 10);
  await expectIdle(page, rows.inGroup);
  await expectIdle(page, rows.group);
});

for (const { name, pick } of CONTROLS) {
  test(`reveals and tints its row, and no other, when keyboard focus is on ${name}`, async ({ page }) => {
    const rows = await openRows(page);
    const [target, control] = pick(rows);

    await tabTo(page, control);
    await expect(control).toBeFocused();
    await expectOnlyRevealed(page, rows, [target]);
  });
}

test('keeps the row revealed while focus stays in it and hides it once focus leaves', async ({ page }) => {
  const rows = await openRows(page);
  await tabTo(page, rows.outside.delete);
  await expectRevealed(page, rows.outside);

  await page.keyboard.press('Tab');
  await expectIdle(page, rows.outside);
});

for (const { name, pick } of SUBJECTS) {
  test(`keeps the buttons of ${name} in the tab order and named while they are hidden`, async ({ page }) => {
    const rows = await openRows(page);
    const target = pick(rows);
    await parkPointer(page);

    await expectActionsHidden(target);
    await expectNamedWhileHidden(target);

    await tabTo(page, target.grip);
    const inOrder = [...(target.add === null ? [] : [target.add]), target.edit, target.delete];
    for (const control of inOrder) {
      await page.keyboard.press('Tab');
      expect(await isFocused(control), 'the next control in the row has focus').toBe(true);
      await expectActionsShown(target);
    }
  });
}

test('reveals a row for keyboard focus and for a different row under the pointer at once', async ({ page }) => {
  const rows = await openRows(page);
  await tabTo(page, rows.outside.edit);
  await pointAt(page, rows.emptyGroup);

  await expectOnlyRevealed(page, rows, [rows.outside, rows.emptyGroup]);
});

test('does not reveal a row after a mouse press on its grip once the pointer has left', async ({ page }) => {
  const rows = await openRows(page);
  const at = centre(await boxOf(rows.outside.grip, 'the grip'));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.up();
  await expectRevealed(page, rows.outside);

  await parkPointer(page);
  await expectIdle(page, rows.outside);
  await expectUntinted(page, rows.outside);
});

for (const { name, pick } of SUBJECTS) {
  test(`moves and resizes nothing in the section when ${name} is revealed by the pointer or by focus`, async ({ page }) => {
    const rows = await openRows(page);
    const target = pick(rows);
    const shown = everyRow(rows);
    await parkPointer(page);
    const before = await layoutOf(page, shown);

    await pointAt(page, target);
    await expectRevealed(page, target);
    expect(await layoutOf(page, shown), 'boxes with the pointer on the row').toEqual(before);

    await parkPointer(page);
    await expectIdle(page, target);
    await tabTo(page, target.edit);
    await expectRevealed(page, target);
    expect(await layoutOf(page, shown), 'boxes with focus in the row').toEqual(before);
  });
}

test.describe('while a row is dragged', () => {
  async function pressGripAndMoveOnto(page: Page, from: ActionRow, onto: ActionRow): Promise<void> {
    await pointAt(page, from);
    const start = centre(await boxOf(from.grip, 'the grip being dragged'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x, start.y + 8, { steps: 4 });
    const end = centre(await boxOf(onto.label, `the name of ${onto.name}`));
    await page.mouse.move(end.x, end.y, { steps: 24 });
  }

  test('reveals and tints no row, the one under the pointer and the one being dragged included', async ({ page }) => {
    const rows = await openRows(page);
    await pointAt(page, rows.outside);
    await expectRevealed(page, rows.outside);

    try {
      await pressGripAndMoveOnto(page, rows.outside, rows.inGroup);
      for (const each of everyRow(rows)) await expectActionsHidden(each);
      await expectUntinted(page, rows.inGroup);
      await expectUntinted(page, rows.outside);

      const end = centre(await boxOf(rows.group.label, 'the name of the group'));
      await page.mouse.move(end.x, end.y, { steps: 8 });
      for (const each of everyRow(rows)) await expectActionsHidden(each);
      await expectUntinted(page, rows.group);
    } finally {
      await page.mouse.up();
    }
  });

  test('reveals the row under the pointer again once the move is dropped', async ({ page }) => {
    const rows = await openRows(page);
    try {
      await pressGripAndMoveOnto(page, rows.outside, rows.emptyGroup);
    } finally {
      await page.mouse.up();
    }
    await expect(accountsSection(page)).not.toHaveAttribute('aria-busy', 'true');

    const at = centre(await boxOf(rows.emptyGroup.label, 'the name of the group'));
    await page.mouse.move(at.x + 1, at.y, { steps: 2 });
    await expectActionsShown(rows.emptyGroup);
  });

  test('reveals the row under the pointer with disabled buttons at the section\'s 60% opacity while the move is being saved', async ({ page }) => {
    const rows = await openRows(page);
    const assets = accountType(page, 'Assets');
    const saving = await holdServerActions(page, SETTINGS_PATH);
    try {
      await drag(page, grip(assets, WALLET), grip(assets, SAVINGS));
      await expect(accountsSection(page)).toHaveAttribute('aria-busy', 'true');

      await parkPointer(page);
      await pointAt(page, rows.group);
      await expect(rows.group.edit).toBeDisabled();
      await expect(rows.group.delete).toBeDisabled();
      await expectDrawnOpacity(rows.group.edit, 0.6, 'Edit of a row under the pointer while saving');
      await expectDrawnOpacity(rows.group.delete, 0.6, 'Delete of a row under the pointer while saving');
    } finally {
      saving.release();
    }
    await expect(accountsSection(page)).not.toHaveAttribute('aria-busy', 'true');
  });
});

test.describe('Edit, Delete, adding to a group and dragging', () => {
  test('open Edit and Delete under the pointer, and Edit saves a rename', async ({ page }) => {
    const rows = await openRows(page);
    await pointAt(page, rows.outside);
    await rows.outside.edit.click();
    const edit = page.getByRole('dialog', { name: 'Edit account', exact: true });
    await expect(edit).toBeVisible();
    await nameField(edit).fill('Purse');
    await save(edit);
    await expect(accountType(page, 'Assets').getByText('Purse')).toBeVisible();

    await pointAt(page, rows.group);
    await rows.group.delete.click();
    const confirm = page.getByRole('dialog', { name: 'Delete group', exact: true });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirm).toBeHidden();
  });

  test('open the dialog by Enter from a hidden Edit, and give focus back to a drawn Edit when it closes', async ({ page }) => {
    const rows = await openRows(page);
    await tabTo(page, rows.outside.edit);
    await page.keyboard.press('Enter');
    const edit = page.getByRole('dialog', { name: 'Edit account', exact: true });
    await expect(edit).toBeVisible();

    await closeDialog(edit);
    await expect(edit).toBeHidden();
    await expect(rows.outside.edit).toBeFocused();
    await expectRevealed(page, rows.outside);
  });

  test('add an Account to a group from its add button, and move an Account into a group by its grip', async ({ page }) => {
    await openRows(page);
    const dialog = await openAddToGroup(page, 'Assets', SAVINGS);
    await nameField(dialog).fill('Piggy');
    await save(dialog);
    await expectInGroup(page, 'Assets', 'Piggy', SAVINGS);

    await showSettings(page);
    await expect(addToGroupButton(page, 'Assets', BANK)).toBeVisible();
    const assets = accountType(page, 'Assets');
    await drag(page, grip(assets, WALLET), grip(assets, BANK));
    await expect(accountsSection(page)).not.toHaveAttribute('aria-busy', 'true');
    await page.reload();
    await expectInGroup(page, 'Assets', WALLET, BANK);
  });
});
