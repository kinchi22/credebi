import { expect, test, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addGroup,
  bandAddButton,
  editAccount,
  grip,
  row,
  showSettings,
  type AccountFields,
} from './accounts';
import {
  addEndedAccount,
  assetsOf,
  editButton,
  endingNow,
  expectGone,
  expectLastRow,
  expectOwnOrder,
  named,
  showEmptiedEquity,
  signInWithOpenBooks,
} from './focus-after-save';
import { BOOKS_OPEN } from './session';

async function addOpen(page: Page, name: string, fields: Omit<AccountFields, 'name'> = {}): Promise<void> {
  await addAccount(page, 'Assets', { activeFrom: BOOKS_OPEN, ...fields, name });
}

test('focuses Edit on the row below after an edit hides an Account', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = named('Above');
  const hidden = named('Hidden');
  const below = named('Below');
  for (const name of [above, hidden, below]) await addOpen(page, name);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden, below]);

  await editAccount(page, 'Assets', hidden, endingNow);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses Edit on the row above after an edit hides the last row of an Account type', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = named('Above');
  const hidden = named('Hidden');
  for (const name of [above, hidden]) await addOpen(page, name);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden]);
  await expectLastRow(assetsOf(page), hidden);

  await editAccount(page, 'Assets', hidden, endingNow);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', above)).toBeFocused();
});

test("focuses Edit on an Account group's heading when it is the row below a hidden Account", async ({ page }) => {
  await signInWithOpenBooks(page);
  const hidden = named('Hidden');
  const group = named('Group');
  await addOpen(page, hidden);
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [hidden, group]);

  await editAccount(page, 'Assets', hidden, endingNow);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', group)).toBeFocused();
});

test('passes over an ended Account that is not shown after an edit hides an Account', async ({ page }) => {
  await signInWithOpenBooks(page);
  const hidden = named('Hidden');
  const ended = named('Ended');
  const below = named('Below');
  await addOpen(page, hidden);
  await addEndedAccount(page, 'Assets', ended);
  await addOpen(page, below);
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [hidden, below]);

  await editAccount(page, 'Assets', hidden, endingNow);

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses the row neighbouring the former place after an edit hides an Account and moves it into an Account group', async ({ page }) => {
  await signInWithOpenBooks(page);
  const above = named('Above');
  const hidden = named('Hidden');
  const below = named('Below');
  const group = named('Group');
  const member = named('Member');
  for (const name of [above, hidden, below]) await addOpen(page, name);
  await addGroup(page, 'Assets', { name: group });
  await addOpen(page, member, { group });
  await showSettings(page);
  await expectOwnOrder(assetsOf(page), [above, hidden, below, group, member]);

  await editAccount(page, 'Assets', hidden, { group, ...endingNow });

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test('focuses the row neighbouring the former place after an edit hides an Account and moves it out of an Account group', async ({ page }) => {
  await signInWithOpenBooks(page);
  const group = named('Group');
  const hidden = named('Hidden');
  const below = named('Below');
  await addGroup(page, 'Assets', { name: group });
  await addOpen(page, hidden, { group });
  await addOpen(page, below, { group });
  await addOpen(page, named('Last'));
  await showSettings(page);
  await expect(grip(row(assetsOf(page), group), hidden)).toBeVisible();
  await expectOwnOrder(assetsOf(page), [group, hidden, below]);

  await editAccount(page, 'Assets', hidden, { group: 'No group', ...endingNow });

  await expectGone(assetsOf(page), hidden);
  await expect(editButton(page, 'Assets', below)).toBeFocused();
});

test("focuses the Band's + Account after an edit hides the only row of an Account type", async ({ page }) => {
  const hidden = named('Hidden');
  await showEmptiedEquity(page, () => addAccount(page, 'Equity', { name: hidden, activeFrom: BOOKS_OPEN }));
  const equity = accountType(page, 'Equity');

  await editAccount(page, 'Equity', hidden, endingNow);

  await expectGone(equity, hidden);
  await expect(bandAddButton(page, 'Equity', 'account')).toBeFocused();
});
