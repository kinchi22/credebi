import { expect, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { typeTile } from './account-type-cues';
import { boxOf } from './accounts';
import {
  amountShown,
  DAY,
  entryMenuButton,
  entryOn,
  escaped,
  type Heading,
  type LineAccount,
  type MultiLineEntry,
  postEntries,
  type TwoLineEntry,
} from './entries';
import { chevron, entryMemo } from './entry-density';
import { type Surface } from './entry-surfaces';
import { pressUntilFocused } from './language';
import { statusSaying } from './section-states';
import { liveRegions } from './settings';
import { BOOKS_OPEN, signIn } from './session';

export const BULK_COUNT = 60;

export const TWO_ENTRIES_DELETED = '2 entries deleted.';

export const headingOf = (run: string, label: string): Heading => ({
  day: DAY,
  title: `${label} ${run.slice(0, 8)}`,
  memo: `${label} memo ${run}`,
});

export const entries3 = (run: string): { readonly first: Heading; readonly second: Heading; readonly third: Heading } => ({
  first: headingOf(run, 'First'),
  second: headingOf(run, 'Second'),
  third: headingOf(run, 'Third'),
});

export const twoLineOf = (
  heading: Heading,
  debitAccount: LineAccount,
  creditAccount: LineAccount,
  amount: string,
): TwoLineEntry => ({ ...entryOn(heading.day, heading.memo, debitAccount, creditAccount, amount), title: heading.title ?? '' });

export async function openWith(
  page: Page,
  surface: Surface,
  toPost: readonly (TwoLineEntry | MultiLineEntry)[],
  width?: ViewportSize,
): Promise<void> {
  if (width !== undefined) await page.setViewportSize(width);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, toPost);
  await surface.open(page);
  const first = toPost[0];
  if (first === undefined) throw new Error('opening a surface needs an Entry to wait for');
  await expect(surface.entry(page, first)).toBeVisible();
}

export const entryName = (heading: Heading): string =>
  `${heading.day} ${heading.title === undefined || heading.title === '' ? heading.memo : heading.title}`;

export const entryNoun = (count: number): string => (count === 1 ? 'entry' : 'entries');

const nameOfSelect = (heading: Heading): string => `Select ${entryName(heading)}`;

export const checkboxOf = (page: Page, heading: Heading): Locator =>
  page.getByRole('checkbox', { name: nameOfSelect(heading), exact: true });

export const selectedBoxes = (page: Page): Locator =>
  page.getByRole('checkbox', { name: /^Select /, checked: true });

export const unselectedBoxes = (page: Page): Locator =>
  page.getByRole('checkbox', { name: /^Select /, checked: false });

export const sheet = (page: Page): Locator => page.getByRole('region', { name: 'Selection', exact: true });

export const countShown = (page: Page, count: number): Locator =>
  sheet(page).getByText(new RegExp(`^${String(count)} selected$`));

export async function selectByMemo(page: Page, surface: Surface, headings: readonly Heading[]): Promise<void> {
  for (const heading of headings) await entryMemo(surface.entry(page, heading), heading).click();
  await expect(countShown(page, headings.length)).toBeVisible();
}

export const accountsDisclosure = (page: Page, count: number): Locator =>
  sheet(page).getByRole('button', { name: `${String(count)} accounts`, exact: true });

export const selectAll = (page: Page, count: number): Locator =>
  sheet(page).getByRole('button', { name: `Select all ${String(count)}`, exact: true });

export const clearButton = (page: Page): Locator => sheet(page).getByRole('button', { name: 'Clear', exact: true });

export const actions = (page: Page): Locator => sheet(page).getByRole('group', { name: 'Actions', exact: true });

export const bulkDelete = (page: Page, count: number): Locator =>
  actions(page).getByRole('button', { name: `Delete ${String(count)} selected ${entryNoun(count)}`, exact: true });

export const bulkDeleteDialog = (page: Page, count: number): Locator =>
  page.getByRole('dialog', { name: `Delete ${String(count)} entries?`, exact: true });

export const announcements = (page: Page): Locator => liveRegions(page.locator('body'));

export const announced = (page: Page, text: string | RegExp): Locator =>
  announcements(page).filter({ hasText: text });

export async function confirmBulkDelete(page: Page, count: number): Promise<void> {
  await bulkDelete(page, count).click();
  await bulkDeleteDialog(page, count).getByRole('button', { name: 'Delete', exact: true }).click();
}

export async function expectSelectionOutcome(page: Page, surface: Surface, outcome: string | RegExp): Promise<void> {
  await expect(sheet(page)).toHaveCount(0);
  await expect(statusSaying(page, outcome)).toHaveCount(1);
  await expect(surface.heading(page)).toBeFocused();
}

export async function reachByKeyboard(page: Page, checkbox: Locator): Promise<void> {
  await pressUntilFocused(page, 'Tab', checkbox, 80).catch(() =>
    pressUntilFocused(page, 'Shift+Tab', checkbox, 160),
  );
}

export async function toggleFromKeyboard(
  page: Page,
  heading: Heading,
  key: 'Space' | 'Shift+Space' = 'Space',
): Promise<void> {
  await reachByKeyboard(page, checkboxOf(page, heading));
  await page.keyboard.press(key);
}

export async function expectSelection(
  page: Page,
  selected: readonly Heading[],
  unselected: readonly Heading[],
): Promise<void> {
  await expect(sheet(page)).toBeVisible();
  await expect(countShown(page, selected.length)).toBeVisible();
  for (const heading of selected) await expect(checkboxOf(page, heading)).toBeChecked();
  for (const heading of unselected) await expect(checkboxOf(page, heading)).not.toBeChecked();
}

export async function expectNotSelecting(page: Page, entry: Locator, others: readonly Heading[]): Promise<void> {
  await expect(entryMenuButton(entry)).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await expect(selectedBoxes(page)).toHaveCount(0);
  for (const heading of others) await expect(checkboxOf(page, heading)).not.toBeChecked();
}

export async function expectTotal(page: Page, total: string): Promise<void> {
  await expect(sheet(page)).toContainText(amountShown(total));
}

const MINUS = '[-\\u2212]';

const netShown = (net: string): RegExp =>
  net.startsWith('-')
    ? new RegExp(`(?<![\\d,.])${MINUS}${escaped(net.slice(1))}(?![\\d,.])`)
    : amountShown(net);

export type Net = readonly [account: string, net: string];

export async function expectNets(page: Page, nets: readonly Net[]): Promise<void> {
  const disclosure = accountsDisclosure(page, nets.length);
  await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
  let above = Number.NEGATIVE_INFINITY;
  for (const [account, net] of nets) {
    const item = sheet(page).getByRole('listitem').filter({ hasText: account }).first();
    await expect(item).toContainText(netShown(net));
    await expect(typeTile(item)).toHaveCount(1);
    const { y } = await boxOf(item, `${account}'s net`);
    expect(y, `${account} is listed after the Account before it`).toBeGreaterThan(above);
    above = y;
  }
}

export async function expandKeepsSelection(page: Page, entry: Locator, heading: Heading): Promise<void> {
  const toggle = chevron(entry, heading);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(checkboxOf(page, heading)).toBeChecked();
}

export type Placed = Heading & { readonly amount: number };

export type Six = readonly [Placed, Placed, Placed, Placed, Placed, Placed];

const POSTED_DAYS = [3, 5, 1, 4, 0, 2];

export const postedOutOfDayOrder = (run: string): readonly Placed[] =>
  POSTED_DAYS.map((offset, index) => ({
    ...headingOf(run, `Ranked ${String(index)}`),
    day: `2026-09-${String(20 - offset).padStart(2, '0')}`,
    amount: (index + 1) * 1000,
  }));

export const postedEntries = (placed: readonly Placed[]): readonly TwoLineEntry[] =>
  placed.map((each) => twoLineOf(each, 'Food', 'Cash', String(each.amount)));

export async function inShownOrder(surface: Surface, page: Page, placed: readonly Placed[]): Promise<Six> {
  await expect(surface.shown(page)).toHaveCount(placed.length);
  const texts = await surface.shown(page).allTextContents();
  const ordered = [...placed].sort(
    (left, right) =>
      texts.findIndex((text) => text.includes(left.memo)) - texts.findIndex((text) => text.includes(right.memo)),
  );
  const [a, b, c, d, e, f] = ordered;
  if (a === undefined || b === undefined || c === undefined || d === undefined || e === undefined || f === undefined) {
    throw new Error('six Entries are shown');
  }
  return [a, b, c, d, e, f];
}

export async function shiftClick(entry: Locator, heading: Heading): Promise<void> {
  await entryMemo(entry, heading).click({ modifiers: ['Shift'] });
}
