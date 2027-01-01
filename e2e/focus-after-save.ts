import { expect, type Locator, type Page } from '@playwright/test';
import { accountType, addAccount, grip, grips, rowButton, showSettings, type AccountType } from './accounts';
import { CATALOGUE } from './language';
import { accountIdsByName, callProcedure, idNamed, withSession } from './seeding';
import { BOOKS_OPEN, signIn } from './session';

const ENDED_ON = '2001-01-01';

export const assetsOf = (page: Page): Locator => accountType(page, 'Assets');

export const editButton = (page: Page, type: AccountType, name: string): Locator =>
  rowButton(accountType(page, type), name, 'Edit');

export const deleteButton = (page: Page, type: AccountType, name: string): Locator =>
  rowButton(accountType(page, type), name, 'Delete');

export async function addEndedAccount(page: Page, type: AccountType, name: string): Promise<void> {
  await addAccount(page, type, { name, activeFrom: BOOKS_OPEN, activeUntil: ENDED_ON });
}

export const endedInThePast = { activeUntil: ENDED_ON } as const;

export async function expectOwnOrder(scope: Locator, names: readonly string[]): Promise<void> {
  const own = names.map((name) => CATALOGUE.en.accounts.move(name));
  await expect
    .poll(async () => {
      const shown = await Promise.all((await grips(scope).all()).map((each) => each.getAttribute('aria-label')));
      return shown.filter((label) => own.includes(label ?? ''));
    })
    .toEqual(own);
}

export async function expectLastRow(scope: Locator, name: string): Promise<void> {
  await expect(grips(scope).last()).toHaveAccessibleName(CATALOGUE.en.accounts.move(name));
}

export async function expectGone(scope: Locator, name: string): Promise<void> {
  await expect(grip(scope, name)).toHaveCount(0);
}

export async function signInWithOpenBooks(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
}

export async function deleteAccountElsewhere(page: Page, name: string): Promise<void> {
  await withSession(page, async (api) => {
    await callProcedure(api, 'accounts.delete', {
      id: idNamed(await accountIdsByName(api), name, 'Account'),
    });
  });
}

export async function showEmptiedEquity(page: Page, fill: () => Promise<void>): Promise<void> {
  await signInWithOpenBooks(page);
  await deleteAccountElsewhere(page, 'Opening balance equity');
  await fill();
  await showSettings(page);
}
