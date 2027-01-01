import { expect, test, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addAccounts,
  addGroup,
  bandAddButton,
  editAccount,
  grip,
  grips,
  NO_GROUP,
  row,
  showSettings,
  type AccountFields,
} from './accounts';
import { uniqueTitle } from './entry-templates';
import {
  addEndedAccount,
  assetsOf,
  editButton,
  endedInThePast,
  expectGone,
  expectLastRow,
  expectOwnOrder,
  showEmptiedEquity,
  signInWithOpenBooks,
} from './focus-after-save';
import { BOOKS_OPEN } from './session';

async function addOpen(page: Page, name: string, fields: Omit<AccountFields, 'name'> = {}): Promise<void> {
  await addAccount(page, 'Assets', { activeFrom: BOOKS_OPEN, ...fields, name });
}

test('focuses Edit on the row below after an edit hides an Account', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const hidden = uniqueTitle('Hidden');
  const below = uniqueTitle('Below');
  await addAccounts(page, 'Assets', [above, hidden, below]);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden, below]);

  await editAccount(page, 'Assets', hidden, endedInThePast);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses Edit on the row above after an edit hides the last row of an Account type', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const hidden = uniqueTitle('Hidden');
  await addAccounts(page, 'Assets', [above, hidden]);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden]);
  await expectLastRow(assetsOf(page), hidden);

  await editAccount(page, 'Assets', hidden, endedInThePast);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', above)).toBeFocused();
});

test("focuses Edit on an Account group's heading when it is the row below a hidden Account", async ({ page }) => {
  await signInWithOpenBooks(page);
  const hidden = uniqueTitle('Hidden');
  const group = uniqueTitle('Group');
  await addOpen(page, hidden);
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [hidden, group]);

  await editAccount(page, 'Assets', hidden, endedInThePast);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', group)).toBeFocused();
});

test('passes over an ended Account that is not shown after an edit hides an Account', async ({ page }) => {
  await signInWithOpenBooks(page);
  const hidden = uniqueTitle('Hidden');
  const ended = uniqueTitle('Ended');
  const below = uniqueTitle('Below');
  await addOpen(page, hidden);
  await addEndedAccount(page, 'Assets', ended);
  await addOpen(page, below);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [hidden, below]);

  await editAccount(page, 'Assets', hidden, endedInThePast);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses the row neighbouring the former place after an edit hides an Account and moves it into an Account group', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = uniqueTitle('Above');
  const hidden = uniqueTitle('Hidden');
  const below = uniqueTitle('Below');
  const group = uniqueTitle('Group');
  const member = uniqueTitle('Member');
  await addAccounts(page, 'Assets', [above, hidden, below]);
  await addGroup(page, 'Assets', { name: group });
  await addOpen(page, member, { group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden, below, group, member]);

  await editAccount(page, 'Assets', hidden, { group, ...endedInThePast });

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses the row neighbouring the former place after an edit hides an Account and moves it out of an Account group', async ({ page }) => {
  await signInWithOpenBooks(page);
  const group = uniqueTitle('Group');
  const hidden = uniqueTitle('Hidden');
  const below = uniqueTitle('Below');
  await addGroup(page, 'Assets', { name: group });
  await addOpen(page, hidden, { group });
  await addOpen(page, below, { group });
  await addOpen(page, uniqueTitle('Last'));
  await showSettings(page);
  await expect(grip(row(assetsOf(page), group), hidden)).toBeVisible();
  await expectOwnOrder(assetsOf(page), [group, hidden, below]);

  await editAccount(page, 'Assets', hidden, { group: NO_GROUP, ...endedInThePast });

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test("focuses the Band's + Account after an edit hides the only row of an Account type", async ({ page }) => {
  const hidden = uniqueTitle('Hidden');
  await showEmptiedEquity(page, () => addAccount(page, 'Equity', { name: hidden, activeFrom: BOOKS_OPEN }));
  const equity = accountType(page, 'Equity');
  await expect(grips(equity)).toHaveCount(1);

  await editAccount(page, 'Equity', hidden, endedInThePast);

  await expectGone(equity, hidden);
  await expect(grips(equity)).toHaveCount(0);
  await expect(bandAddButton(page, 'Equity', 'account')).toBeFocused();
});
