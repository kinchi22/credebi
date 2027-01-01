import { expect, test } from '@playwright/test';
import {
  addAccount,
  addGroup,
  confirmDelete,
  openDelete,
  remove,
  showEndedAccounts,
  showSettings,
} from './accounts';
import { uniqueTitle } from './entry-templates';
import {
  addEndedAccount,
  assetsOf,
  deleteAccountElsewhere,
  deleteButton,
  expectGone,
  expectLastRow,
  expectOwnOrder,
  signInWithOpenBooks,
} from './focus-after-save';

test('focuses the row above after the last row of an Account type is deleted', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const doomed = uniqueTitle('Doomed');
  await addAccount(page, 'Assets', { name: above });
  await addAccount(page, 'Assets', { name: doomed });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, doomed]);
  await expectLastRow(assetsOf(page), doomed);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', above)).toBeFocused();
});

test("focuses an Account group's heading when it is the row below a deleted Account", async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const group = uniqueTitle('Group');
  await addAccount(page, 'Assets', { name: doomed });
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, group]);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', group)).toBeFocused();
});

test("focuses an Account group's heading after its last Account, the last row of the Account type, is deleted", async ({ page }) => {
  await signInWithOpenBooks(page);
  const group = uniqueTitle('Group');
  const doomed = uniqueTitle('Doomed');
  await addGroup(page, 'Assets', { name: group });
  await addAccount(page, 'Assets', { name: doomed, group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [group, doomed]);
  await expectLastRow(assetsOf(page), doomed);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', group)).toBeFocused();
});

test('focuses the row above after an Account group, the last row of the Account type, is deleted', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const doomed = uniqueTitle('Doomed');
  await addAccount(page, 'Assets', { name: above });
  await addGroup(page, 'Assets', { name: doomed });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, doomed]);
  await expectLastRow(assetsOf(page), doomed);

  await remove(page, 'Assets', doomed, 'group');

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', above)).toBeFocused();
});

test('passes over an ended Account that is not shown, below the deleted row', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const ended = uniqueTitle('Ended');
  const below = uniqueTitle('Below');
  await addAccount(page, 'Assets', { name: doomed });
  await addEndedAccount(page, 'Assets', ended);
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, below]);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});

test('passes over an ended Account that is not shown, above the deleted last row', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const ended = uniqueTitle('Ended');
  const doomed = uniqueTitle('Doomed');
  await addAccount(page, 'Assets', { name: above });
  await addEndedAccount(page, 'Assets', ended);
  await addAccount(page, 'Assets', { name: doomed });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, doomed]);
  await expectLastRow(assetsOf(page), doomed);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', above)).toBeFocused();
});

test('counts an ended Account that is shown as the neighbouring row', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const ended = uniqueTitle('Ended');
  await addAccount(page, 'Assets', { name: doomed });
  await addEndedAccount(page, 'Assets', ended);
  await showSettings(page);
  await showEndedAccounts(page).check();
  await expectOwnOrder(assetsOf(page), [doomed, ended]);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', ended)).toBeFocused();
});

test("focuses an Account group's heading when it is the row below a deleted Account group", async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const group = uniqueTitle('Group');
  await addGroup(page, 'Assets', { name: doomed });
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, group]);

  await remove(page, 'Assets', doomed, 'group');

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', group)).toBeFocused();
});

test('passes over an ended Account that is not shown, below a deleted Account group', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const ended = uniqueTitle('Ended');
  const below = uniqueTitle('Below');
  await addGroup(page, 'Assets', { name: doomed });
  await addEndedAccount(page, 'Assets', ended);
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, below]);

  await remove(page, 'Assets', doomed, 'group');

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});

test('passes over a neighbouring row that was deleted elsewhere too', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const elsewhere = uniqueTitle('Elsewhere');
  const below = uniqueTitle('Below');
  await addAccount(page, 'Assets', { name: doomed });
  await addAccount(page, 'Assets', { name: elsewhere });
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, elsewhere, below]);
  const dialog = await openDelete(page, 'Assets', doomed);
  await deleteAccountElsewhere(page, elsewhere);

  await confirmDelete(dialog);

  await expect(dialog).toBeHidden();
  await expectGone(assetsOf(page), doomed);
  await expectGone(assetsOf(page), elsewhere);
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});
