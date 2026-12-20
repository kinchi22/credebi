import { expect, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  accountsSection,
  addAccount,
  addGroup,
  addToGroupButton,
  boxOf,
  centre,
  dayInBrowser,
  grip,
  headingRow,
  row,
  showEndedAccounts,
  showSettings,
  type Box,
  type Point,
} from './accounts';
import { endedButton, rowName } from './ended-account-mark';
import { signIn } from './session';
import { viewportOf } from './viewport';

export type RowKind = 'outside' | 'inGroup' | 'group';

export type ActionRow = {
  readonly kind: RowKind;
  readonly name: string;
  readonly element: Locator;
  readonly label: Locator;
  readonly description: Locator | null;
  readonly grip: Locator;
  readonly add: Locator | null;
  readonly ended: Locator | null;
  readonly edit: Locator;
  readonly delete: Locator;
};

export type ActionRows = {
  readonly outside: ActionRow;
  readonly inGroup: ActionRow;
  readonly group: ActionRow;
  readonly emptyGroup: ActionRow;
  readonly endedAccount: ActionRow;
};

export const WALLET = 'Wallet';
export const BANK = 'Bank';
export const CHECKING = 'Checking';
export const SAVINGS = 'Savings';
export const OLD_PURSE = 'Old purse';

const DESCRIPTIONS = {
  [WALLET]: 'Pocket money',
  [BANK]: 'Day to day',
  [CHECKING]: 'Paid in monthly',
} as const;

export const TALL = 2400;

export const MIST_PALE = [246, 250, 248] as const;

const TINT_REACH = 4;

const PROBE_INSIDE = 2;

const PROBE_OUTSIDE = 6;

const PROBE_BELOW_TOP = 5;

const TAB_LIMIT = 300;

const PARKED: Point = { x: 2, y: 2 };

type Opaque = {
  readonly parentElement: Opaque | null;
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Opaque) => { readonly opacity: string } } | null;
  };
};

type Positioned = {
  getBoundingClientRect: () => Box;
  readonly ownerDocument: { readonly defaultView: { readonly scrollX: number; readonly scrollY: number } | null };
};

type Focusable = { readonly ownerDocument: { readonly activeElement: unknown } };

function actionRow(
  page: Page,
  kind: RowKind,
  name: string,
  description: string | null,
  extras: { readonly ended?: boolean } = {},
): ActionRow {
  const assets = accountType(page, 'Assets');
  const element = kind === 'group' ? headingRow(assets, name) : row(assets, name);
  return {
    kind,
    name,
    element,
    label: rowName(assets, name),
    description: description === null ? null : element.getByText(description),
    grip: grip(assets, name),
    add: kind === 'group' ? addToGroupButton(page, 'Assets', name) : null,
    ended: extras.ended === true ? endedButton(assets, name) : null,
    edit: element.getByRole('button', { name: 'Edit', exact: true }).first(),
    delete: element.getByRole('button', { name: 'Delete', exact: true }).first(),
  };
}

export function actionRows(page: Page): ActionRows {
  return {
    outside: actionRow(page, 'outside', WALLET, DESCRIPTIONS[WALLET]),
    inGroup: actionRow(page, 'inGroup', CHECKING, DESCRIPTIONS[CHECKING]),
    group: actionRow(page, 'group', BANK, DESCRIPTIONS[BANK]),
    emptyGroup: actionRow(page, 'group', SAVINGS, null),
    endedAccount: actionRow(page, 'outside', OLD_PURSE, null, { ended: true }),
  };
}

export const everyRow = (rows: ActionRows): readonly ActionRow[] => [
  rows.outside,
  rows.inGroup,
  rows.group,
  rows.emptyGroup,
  rows.endedAccount,
];

export async function seedActionRows(page: Page): Promise<void> {
  await signIn(page);
  await addGroup(page, 'Assets', { name: BANK, description: DESCRIPTIONS[BANK] });
  await addGroup(page, 'Assets', { name: SAVINGS });
  await addAccount(page, 'Assets', { name: WALLET, description: DESCRIPTIONS[WALLET] });
  await addAccount(page, 'Assets', { name: CHECKING, group: BANK, description: DESCRIPTIONS[CHECKING] });
  await addAccount(page, 'Assets', {
    name: OLD_PURSE,
    activeFrom: await dayInBrowser(page, -30),
    activeUntil: await dayInBrowser(page, -1),
  });
}

export async function showActionRows(page: Page): Promise<ActionRows> {
  await showSettings(page);
  await showEndedAccounts(page).check();
  const rows = actionRows(page);
  for (const each of everyRow(rows)) await expect(each.grip).toBeVisible();
  return rows;
}

export async function openActionRows(page: Page, size: { readonly width: number; readonly height: number }): Promise<ActionRows> {
  await seedActionRows(page);
  await page.setViewportSize(size);
  return showActionRows(page);
}

export async function parkPointer(page: Page): Promise<void> {
  await page.mouse.move(PARKED.x, PARKED.y);
}

async function pointAtLocator(page: Page, target: Locator, what: string): Promise<void> {
  const at = centre(await boxOf(target, what));
  await page.mouse.move(at.x, at.y, { steps: 4 });
}

export const pointAt = (page: Page, target: ActionRow): Promise<void> =>
  pointAtLocator(page, target.label, `the name of ${target.name}`);

export async function pointOntoButtons(page: Page, target: ActionRow): Promise<void> {
  await pointAt(page, target);
  await pointAtLocator(page, target.edit, `Edit of ${target.name}`);
  await pointAtLocator(page, target.delete, `Delete of ${target.name}`);
}

export async function pointLeftOfGrip(page: Page, target: ActionRow, distance: number): Promise<void> {
  const box = await boxOf(target.grip, `the grip of ${target.name}`);
  await page.mouse.move(box.x - distance, centre(box).y, { steps: 4 });
}

export async function drawnOpacity(element: Locator): Promise<number> {
  return element.evaluate((each: Opaque) => {
    let product = 1;
    for (let node: Opaque | null = each; node !== null; node = node.parentElement) {
      product *= Number(node.ownerDocument.defaultView?.getComputedStyle(node).opacity ?? '1');
    }
    return product;
  });
}

export async function expectDrawnOpacity(element: Locator, opacity: number, what: string): Promise<void> {
  await expect.poll(() => drawnOpacity(element), { message: what }).toBeCloseTo(opacity, 2);
}

export async function expectActionsHidden(target: ActionRow): Promise<void> {
  await expectDrawnOpacity(target.edit, 0, `Edit of ${target.name} is not drawn`);
  await expectDrawnOpacity(target.delete, 0, `Delete of ${target.name} is not drawn`);
}

export async function expectActionsShown(target: ActionRow): Promise<void> {
  await expectDrawnOpacity(target.edit, 1, `Edit of ${target.name} is drawn`);
  await expectDrawnOpacity(target.delete, 1, `Delete of ${target.name} is drawn`);
}

export async function expectNamedWhileHidden(target: ActionRow): Promise<void> {
  await expect(target.edit).toHaveCount(1);
  await expect(target.delete).toHaveCount(1);
  await expect(target.edit).toHaveAccessibleName('Edit');
  await expect(target.delete).toHaveAccessibleName('Delete');
}

type Rgb = readonly [number, number, number];

const paintSource = (png: string, points: readonly Point[]): string => `(async () => {
  const points = ${JSON.stringify(points)};
  const blob = await (await fetch('data:image/png;base64,${png}')).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  return points.map((point) => Array.from(context.getImageData(Math.floor(point.x), Math.floor(point.y), 1, 1).data).slice(0, 3));
})()`;

async function paintedAt(page: Page, points: readonly Point[]): Promise<readonly Rgb[]> {
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate<readonly Rgb[]>(paintSource(png, points));
}

const isMistPale = (colour: Rgb | undefined): boolean =>
  colour !== undefined && colour.every((channel, index) => Math.abs(channel - (MIST_PALE[index] ?? 0)) <= 3);

type Tint = { readonly leftInside: boolean; readonly rightInside: boolean; readonly leftOutside: boolean; readonly rightOutside: boolean };

async function tintOf(page: Page, target: ActionRow): Promise<Tint> {
  const first = await boxOf(target.grip, `the grip of ${target.name}`);
  const last = await boxOf(target.delete, `Delete of ${target.name}`);
  const height = viewportOf(page).height;
  if (first.y + first.height > height || first.y < 0) throw new Error(`${target.name} is not in the viewport`);
  const y = first.y + PROBE_BELOW_TOP;
  const right = last.x + last.width;
  const [leftInside, rightInside, leftOutside, rightOutside] = (
    await paintedAt(page, [
      { x: first.x - PROBE_INSIDE, y },
      { x: right + PROBE_INSIDE, y },
      { x: first.x - PROBE_OUTSIDE, y },
      { x: right + PROBE_OUTSIDE, y },
    ])
  ).map(isMistPale);
  return {
    leftInside: leftInside === true,
    rightInside: rightInside === true,
    leftOutside: leftOutside === true,
    rightOutside: rightOutside === true,
  };
}

export async function expectTinted(page: Page, target: ActionRow): Promise<void> {
  await expect
    .poll(() => tintOf(page, target), { message: `${target.name} is tinted from its grip to Delete, ${String(TINT_REACH)}px past each` })
    .toEqual({ leftInside: true, rightInside: true, leftOutside: false, rightOutside: false });
}

export async function expectUntinted(page: Page, target: ActionRow): Promise<void> {
  await expect
    .poll(() => tintOf(page, target), { message: `${target.name} is not tinted` })
    .toEqual({ leftInside: false, rightInside: false, leftOutside: false, rightOutside: false });
}

export async function expectRevealed(page: Page, target: ActionRow): Promise<void> {
  await expectActionsShown(target);
  await expectTinted(page, target);
}

export async function expectIdle(page: Page, target: ActionRow): Promise<void> {
  await expectActionsHidden(target);
  await expectUntinted(page, target);
}

export async function expectOnlyRevealed(
  page: Page,
  rows: ActionRows,
  revealed: readonly ActionRow[],
): Promise<void> {
  for (const each of everyRow(rows)) {
    if (revealed.includes(each)) await expectRevealed(page, each);
    else await expectIdle(page, each);
  }
}

export async function expectEveryActionDrawn(page: Page, opacity: number): Promise<void> {
  const actions = accountsSection(page).getByRole('button', { name: /^(?:Edit|Delete)$/ });
  const count = await actions.count();
  expect(count, 'the section has Edit and Delete buttons').toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    await expectDrawnOpacity(actions.nth(index), opacity, `Edit or Delete number ${String(index)}`);
  }
}

export async function expectShownAtAllTimes(target: ActionRow): Promise<void> {
  const always = [target.grip, target.add, target.ended].filter((each): each is Locator => each !== null);
  for (const each of always) {
    await expect(each).toBeVisible();
    await expectDrawnOpacity(each, 1, `a control of ${target.name} that is always drawn`);
  }
}

export const isFocused = (element: Locator): Promise<boolean> =>
  element.evaluate((each: Focusable) => each === each.ownerDocument.activeElement);

export async function tabTo(page: Page, target: Locator): Promise<void> {
  await parkPointer(page);
  await showEndedAccounts(page).focus();
  for (let pressed = 0; pressed < TAB_LIMIT; pressed += 1) {
    await page.keyboard.press('Tab');
    if (await isFocused(target)) return;
  }
  throw new Error(`Tab did not reach the control within ${String(TAB_LIMIT)} presses`);
}

export async function pageBox(element: Locator): Promise<Box> {
  return element.evaluate((each: Positioned) => {
    const rect = each.getBoundingClientRect();
    const view = each.ownerDocument.defaultView;
    return {
      x: rect.x + (view?.scrollX ?? 0),
      y: rect.y + (view?.scrollY ?? 0),
      width: rect.width,
      height: rect.height,
    };
  });
}

const round = (box: Box): Box => ({
  x: Math.round(box.x * 100) / 100,
  y: Math.round(box.y * 100) / 100,
  width: Math.round(box.width * 100) / 100,
  height: Math.round(box.height * 100) / 100,
});

export async function layoutOf(page: Page, rows: readonly ActionRow[]): Promise<readonly Box[]> {
  const buttons = await accountsSection(page).getByRole('button').all();
  const texts = rows.flatMap((each) => [each.element, each.label, ...(each.description === null ? [] : [each.description])]);
  const boxes = await Promise.all([accountsSection(page), ...buttons, ...texts].map(pageBox));
  return boxes.map(round);
}
