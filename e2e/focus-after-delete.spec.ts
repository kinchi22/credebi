import { expect, test } from '@playwright/test';
import { addAccount, addGroup, remove, showSettings } from './accounts';
import { uniqueTitle } from './entry-templates';
import {
  assetsOf,
  deleteButton,
  expectGone,
  expectOwnOrder,
  signInWithOpenBooks,
} from './focus-after-save';

test('focuses Delete on the neighbouring row after an Account is deleted', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const below = uniqueTitle('Below');
  await addAccount(page, 'Assets', { name: doomed });
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, below]);

  await remove(page, 'Assets', doomed);

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});

test('focuses Delete on the neighbouring row after an Account group is deleted', async ({ page }) => {
  await signInWithOpenBooks(page);
  const doomed = uniqueTitle('Doomed');
  const below = uniqueTitle('Below');
  await addGroup(page, 'Assets', { name: doomed });
  await addAccount(page, 'Assets', { name: below });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [doomed, below]);

  await remove(page, 'Assets', doomed, 'group');

  await expectGone(assetsOf(page), doomed);
  await expect(deleteButton(page, 'Assets', below)).toBeFocused();
});
