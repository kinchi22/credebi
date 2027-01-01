import { expect, type Locator, type Page } from '@playwright/test';
import { closeDialog } from './dialog';
import {
  type AccountType,
  accountChoices,
  nameOf,
  typeGroupName,
  type AddedAccount,
  type Side,
} from './entries';
import { CATALOGUE, type Language } from './language';
import { ACCOUNT_TYPE_OF, accountGroupIdsByName, callProcedure, idNamed, withSession } from './seeding';
import { busySections } from './section-states';
import { BOOKS_OPEN, signIn } from './session';
import { viewportOf } from './viewport';

export { BOOKS_OPEN };

export type { AccountType };

export type Kind = 'account' | 'group';

export type AccountFields = {
  readonly name?: string;
  readonly description?: string;
  readonly group?: string;
  readonly activeFrom?: string;
  readonly activeUntil?: string;
  readonly fixed?: boolean;
};

export type GroupFields = {
  readonly name?: string;
  readonly description?: string;
};

const textIn = (shown: Language): (typeof CATALOGUE)[Language]['accounts'] => CATALOGUE[shown].accounts;

export const accountsSection = (page: Page, shown: Language = 'en'): Locator =>
  page.getByRole('region', { name: textIn(shown).section, exact: true });

export const accountType = (page: Page, type: AccountType, shown: Language = 'en'): Locator =>
  accountsSection(page, shown).getByRole('group', { name: textIn(shown).types[type], exact: true });

export const showEndedAccounts = (page: Page, shown: Language = 'en'): Locator =>
  accountsSection(page, shown).getByRole('checkbox', { name: textIn(shown).showEnded, exact: true });

export const grip = (scope: Locator | Page, name: string, shown: Language = 'en'): Locator =>
  scope.getByRole('button', { name: textIn(shown).move(name), exact: true });

export const grips = (scope: Locator | Page, shown: Language = 'en'): Locator =>
  scope.getByRole('button', { name: textIn(shown).anyMove });

export const row = (scope: Locator, name: string, shown: Language = 'en'): Locator =>
  scope.getByRole('listitem').filter({ has: grip(scope.page(), name, shown) }).last();

const button = (scope: Locator, name: string): Locator =>
  scope.getByRole('button', { name, exact: true });

export const rowButton = (scope: Locator, name: string, action: 'Edit' | 'Delete'): Locator =>
  button(row(scope, name), action).first();

const dialogNamed = (page: Page, name: string): Locator =>
  page.getByRole('dialog', { name, exact: true });

export const addDialog = (page: Page, kind: Kind): Locator =>
  dialogNamed(page, `Add ${kind}`);

const deleteDialog = (page: Page, kind: Kind): Locator =>
  dialogNamed(page, `Delete ${kind}`);

export const groupField = (dialog: Locator, shown: Language = 'en'): Locator =>
  dialog.getByLabel(textIn(shown).group, { exact: true });

export const chosenGroup = (dialog: Locator, shown: Language = 'en'): Locator =>
  groupField(dialog, shown).locator('option:checked');

export const addedConfirmation = (dialog: Locator): Locator =>
  dialog.getByRole('status').filter({ hasText: /was added\.$/ });

export const nameField = (dialog: Locator, shown: Language = 'en'): Locator =>
  dialog.getByLabel(textIn(shown).name, { exact: true });

export const descriptionField = (dialog: Locator, shown: Language = 'en'): Locator =>
  dialog.getByLabel(textIn(shown).description, { exact: true });

export const activeFrom = (dialog: Locator): Locator =>
  dialog.getByLabel('Active from', { exact: true });

export const activeUntil = (dialog: Locator): Locator =>
  dialog.getByLabel('Active until', { exact: true });

async function fill(dialog: Locator, fields: AccountFields): Promise<void> {
  if (fields.name !== undefined) await nameField(dialog).fill(fields.name);
  if (fields.description !== undefined) await descriptionField(dialog).fill(fields.description);
  if (fields.group !== undefined) await groupField(dialog).selectOption({ label: fields.group });
  if (fields.activeFrom !== undefined) await activeFrom(dialog).fill(fields.activeFrom);
  if (fields.activeUntil !== undefined) await activeUntil(dialog).fill(fields.activeUntil);
}

export async function showSettings(page: Page): Promise<void> {
  await page.goto('/settings');
  await expect(accountsSection(page)).toBeVisible();
  await expect(busySections(page)).toHaveCount(0);
}

export async function openSettings(page: Page): Promise<void> {
  await signIn(page);
  await showSettings(page);
}

export const bandAddButton = (page: Page, type: AccountType, kind: Kind): Locator =>
  button(accountType(page, type), `Add ${kind}`);

export async function openAdd(page: Page, type: AccountType, kind: Kind): Promise<Locator> {
  await bandAddButton(page, type, kind).click();
  const dialog = addDialog(page, kind);
  await expect(dialog).toBeVisible();
  return dialog;
}

export const addToGroupButton = (
  page: Page,
  type: AccountType,
  group: string,
  shown: Language = 'en',
): Locator => button(accountType(page, type, shown), textIn(shown).addTo(group));

export async function openAddToGroup(page: Page, type: AccountType, group: string): Promise<Locator> {
  await addToGroupButton(page, type, group).click();
  const dialog = addDialog(page, 'account');
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function pressSave(dialog: Locator): Promise<void> {
  await button(dialog, 'Save').click();
}

export async function save(dialog: Locator): Promise<void> {
  await pressSave(dialog);
  await expect(dialog).toBeHidden();
}

export async function expectRefused(dialog: Locator): Promise<void> {
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog).toBeVisible();
}

export async function addAccountThroughForm(
  page: Page,
  type: AccountType,
  fields: AccountFields & { readonly name: string },
): Promise<void> {
  const dialog = await openAdd(page, type, 'account');
  await fill(dialog, fields);
  await save(dialog);
}

export async function addGroupThroughForm(
  page: Page,
  type: AccountType,
  fields: GroupFields & { readonly name: string },
): Promise<void> {
  const dialog = await openAdd(page, type, 'group');
  await fill(dialog, fields);
  await save(dialog);
}

export async function addAccount(
  page: Page,
  type: AccountType,
  fields: AccountFields & { readonly name: string },
): Promise<void> {
  const activeFrom = fields.activeFrom ?? (await dayInBrowser(page));
  await withSession(page, async (api) => {
    const groupId =
      fields.group === undefined
        ? null
        : idNamed(await accountGroupIdsByName(api, type), fields.group, `${type} group`);
    await callProcedure(api, 'accounts.add', {
      accountType: ACCOUNT_TYPE_OF[type],
      name: fields.name,
      description: fields.description ?? '',
      groupId,
      activeFrom,
      activeUntil: fields.activeUntil ?? null,
      fixed: fields.fixed ?? false,
    });
  });
}

export async function addAccounts(page: Page, type: AccountType, names: readonly string[]): Promise<void> {
  for (const name of names) {
    await addAccount(page, type, { name, activeFrom: BOOKS_OPEN });
  }
}

export async function addGroup(
  page: Page,
  type: AccountType,
  fields: GroupFields & { readonly name: string },
): Promise<void> {
  await withSession(page, async (api) => {
    await callProcedure(api, 'accounts.addGroup', {
      accountType: ACCOUNT_TYPE_OF[type],
      name: fields.name,
      description: fields.description ?? '',
    });
  });
}

export const ROW_KINDS: readonly (readonly [kind: Kind, noun: string, add: typeof addAccount | typeof addGroup])[] = [
  ['account', 'Account', addAccount],
  ['group', 'Account group', addGroup],
];

export async function openEdit(
  page: Page,
  type: AccountType,
  name: string,
  kind: Kind = 'account',
): Promise<Locator> {
  return openEditIn(page, 'en', type, name, kind);
}

export async function editAccount(
  page: Page,
  type: AccountType,
  name: string,
  fields: AccountFields,
): Promise<void> {
  const dialog = await openEdit(page, type, name);
  await fill(dialog, fields);
  await save(dialog);
}

export async function openDelete(
  page: Page,
  type: AccountType,
  name: string,
  kind: Kind = 'account',
): Promise<Locator> {
  await rowButton(accountType(page, type), name, 'Delete').click();
  const dialog = deleteDialog(page, kind);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function confirmDelete(dialog: Locator): Promise<void> {
  await button(dialog, 'Delete').click();
}

export async function expectOrder(scope: Locator, names: readonly string[], shown: Language = 'en'): Promise<void> {
  await expect(grips(scope, shown)).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(grips(scope, shown).nth(index)).toHaveAccessibleName(textIn(shown).move(name));
  }
}

export async function openEditIn(
  page: Page,
  shown: Language,
  type: AccountType,
  name: string,
  kind: Kind,
): Promise<Locator> {
  const text = textIn(shown);
  await button(row(accountType(page, type, shown), name, shown), text.edit).first().click();
  const dialog = dialogNamed(page, text.editTitle[kind]);
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function remove(page: Page, type: AccountType, name: string, kind: Kind = 'account'): Promise<void> {
  const dialog = await openDelete(page, type, name, kind);
  await confirmDelete(dialog);
  await expect(dialog).toBeHidden();
}

export async function expectInGroup(
  page: Page,
  type: AccountType,
  name: string,
  group: string,
): Promise<void> {
  const dialog = await openEdit(page, type, name);
  await expect(chosenGroup(dialog)).toHaveText(group);
  await closeDialog(dialog);
  await expect(dialog).toBeHidden();
}

export const NO_GROUP = 'No group';

export type Point = { readonly x: number; readonly y: number };

export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

export const centre = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

export const bottom = (box: Box): number => box.y + box.height;

export const right = (box: Box): number => box.x + box.width;

export async function boxOf(locator: Locator, what: string): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`${what} is not on screen`);
  return box;
}

const DND_KIT_DEFAULT_AUTO_SCROLL_EDGE_SHARE = 0.2;
const DND_KIT_CLICK_BLOCK_AFTER_DROP_MS = 50;

function viewportHeight(page: Page): number {
  return viewportOf(page).height;
}

async function centreInViewport(page: Page, from: Point, to: Point): Promise<void> {
  const by = (from.y + to.y) / 2 - viewportHeight(page) / 2;
  await page.evaluate(`window.scrollBy(0, ${String(by)})`);
}

async function waitOutDndKitClickBlock(page: Page): Promise<void> {
  await page.evaluate(
    (milliseconds) =>
      new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
      }),
    DND_KIT_CLICK_BLOCK_AFTER_DROP_MS,
  );
}

function expectClearOfAutoScroll(page: Page, from: Point, to: Point): void {
  const distance = Math.abs(to.y - from.y);
  const limit = viewportHeight(page) * (1 - 2 * DND_KIT_DEFAULT_AUTO_SCROLL_EDGE_SHARE);
  if (distance >= limit) {
    throw new Error(
      `the drag spans ${String(Math.round(distance))}px, and only a drag under ${String(Math.round(limit))}px keeps both ends out of dnd-kit's auto-scroll band at the viewport's edges`,
    );
  }
}

export async function dragTo(page: Page, from: Locator, target: Point): Promise<void> {
  const measured = centre(await boxOf(from, 'the grip being dragged'));
  await centreInViewport(page, measured, target);
  await from.hover();
  const start = centre(await boxOf(from, 'the grip being dragged'));
  const end = { x: target.x + start.x - measured.x, y: target.y + start.y - measured.y };
  expectClearOfAutoScroll(page, start, end);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  const direction = end.y > start.y ? 1 : -1;
  await page.mouse.move(start.x, start.y + direction * 8, { steps: 4 });
  await page.mouse.move(end.x, end.y, { steps: 24 });
  await page.mouse.up();
  await waitOutDndKitClickBlock(page);
}

export async function drag(page: Page, from: Locator, onto: Locator): Promise<void> {
  const start = centre(await boxOf(from, 'the grip being dragged'));
  const end = await boxOf(onto, 'the grip dropped onto');
  const middle = centre(end);
  const direction = middle.y > start.y ? 1 : -1;
  await dragTo(page, from, { x: middle.x, y: middle.y + (direction * end.height) / 4 });
}

export const headingRow = (scope: Locator, group: string): Locator =>
  row(scope, group)
    .locator('*')
    .filter({ has: grip(scope.page(), group) })
    .filter({ hasNot: scope.page().getByRole('list') })
    .first();

export async function headingRowMiddle(scope: Locator, group: string): Promise<Point> {
  return centre(await boxOf(headingRow(scope, group), `the heading row of ${group}`));
}

export async function headingRowTopEdge(scope: Locator, group: string): Promise<Point> {
  const heading = await boxOf(headingRow(scope, group), `the heading row of ${group}`);
  return { x: centre(heading).x, y: heading.y + 2 };
}

export async function endOfList(scope: Locator): Promise<Point> {
  const list = await boxOf(scope, 'the Account type');
  const rows = await scope.getByRole('listitem').filter({ has: grips(scope.page()) }).all();
  if (rows.length === 0) throw new Error('the Account type has no rows to drop below');
  const rowsEnd = Math.max(...(await Promise.all(rows.map(async (item) => bottom(await boxOf(item, 'a row'))))));
  const end = bottom(list);
  expect(end - rowsEnd, 'the Account type ends in a drop zone below its rows').toBeGreaterThan(0);
  return { x: centre(list).x, y: (rowsEnd + end) / 2 };
}

export async function dayInBrowser(page: Page, daysFromToday = 0): Promise<string> {
  return page.evaluate((offset) => {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    const two = (value: number): string => String(value).padStart(2, '0');
    return `${String(day.getFullYear()).padStart(4, '0')}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
  }, daysFromToday);
}

export const offeredType = (form: Locator, side: Side, type: AccountType): Locator =>
  accountChoices(form, side).getByRole('group', { name: typeGroupName(type) });

export const OLD_WALLET: AddedAccount = { added: 'Old wallet' };

export const WALLET_ACTIVE_FROM = '2026-09-01';

export const WALLET_IN_USE = '2026-09-15';

export const WALLET_STILL_IN_USE = '2026-09-20';

export const WALLET_ACTIVE_UNTIL = '2026-09-30';

export const WALLET_ENDED = '2026-10-05';

export async function addOldWallet(page: Page): Promise<void> {
  await addAccount(page, 'Assets', {
    name: nameOf(OLD_WALLET),
    activeFrom: WALLET_ACTIVE_FROM,
    activeUntil: WALLET_ACTIVE_UNTIL,
  });
}

type Edged = {
  readonly ownerDocument: {
    readonly defaultView: {
      getComputedStyle: (element: Edged) => { readonly paddingRight: string; readonly borderRightWidth: string };
    } | null;
  };
};

export async function insetOf(element: Locator): Promise<number> {
  const { paddingRight, borderRightWidth } = await element.evaluate((each: Edged) => {
    const style = each.ownerDocument.defaultView?.getComputedStyle(each);
    return { paddingRight: style?.paddingRight ?? '', borderRightWidth: style?.borderRightWidth ?? '' };
  });
  const inset = parseFloat(paddingRight) + parseFloat(borderRightWidth);
  expect(Number.isFinite(inset), `an inset of ${paddingRight} and ${borderRightWidth}`).toBe(true);
  return inset;
}

export async function contentEndOf(element: Locator, called: string): Promise<number> {
  const box = await boxOf(element, called);
  return box.x + box.width - (await insetOf(element));
}
