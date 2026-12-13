import { expect, type Locator, type Page } from '@playwright/test';
import { typeTile } from './account-type-cues';
import { boxOf } from './accounts';
import { amountShown, DAY, entries, type Heading, listedHeading, postEntries, type LineAccount, type MultiLineEntry, type TwoLineEntry } from './entries';
import { chevron, line } from './entry-density';
import { loadNext, openLogWith, shownEntries } from './entry-log-pages';
import { resultFor, results, search } from './entry-search';
import { loadNextResults, openSearchWith, shownResults } from './entry-search-pages';
import { ENTRY_SEARCH_PATH } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { tabTo } from './language';

export { line };

export const PAGE_SIZE = 50;

export const BULK_COUNT = 60;

export type Surface = {
  readonly name: string;
  readonly open: (page: Page) => Promise<void>;
  readonly openBulk: (page: Page, count: number) => Promise<void>;
  readonly entry: (page: Page, heading: Heading) => Locator;
  readonly shown: (page: Page) => Locator;
  readonly loadNext: (page: Page, alreadyShown: number, expected: number) => Promise<void>;
};

export const ENTRY_LOG: Surface = {
  name: 'the Entry log',
  open: async (page) => {
    await page.goto('/entries');
    await expect(entries(page)).toBeVisible();
  },
  openBulk: openLogWith,
  entry: listedHeading,
  shown: shownEntries,
  loadNext,
};

export const ENTRY_SEARCH: Surface = {
  name: 'Entry search',
  open: async (page) => {
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});
    await expect(results(page)).toBeVisible();
  },
  openBulk: (page, count) => openSearchWith(page, count),
  entry: (page, heading) => resultFor(page, heading.memo),
  shown: shownResults,
  loadNext: loadNextResults,
};

export const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];

export const headingOf = (run: string, label: string): Heading => ({
  day: DAY,
  title: `${label} ${run.slice(0, 8)}`,
  memo: `${label} memo ${run}`,
});

export const twoLineOf = (
  heading: Heading,
  debitAccount: LineAccount,
  creditAccount: LineAccount,
  amount: string,
): TwoLineEntry => ({ ...heading, debitAccount, creditAccount, amount });

export async function openWith(
  page: Page,
  surface: Surface,
  toPost: readonly (TwoLineEntry | MultiLineEntry)[],
): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, toPost);
  await surface.open(page);
  const first = toPost[0];
  if (first === undefined) throw new Error('opening a surface needs an Entry to wait for');
  await expect(surface.entry(page, first)).toBeVisible();
}

const nameOfSelect = (heading: Heading): string =>
  `Select ${heading.day} ${heading.title === undefined || heading.title === '' ? heading.memo : heading.title}`;

export const checkboxOf = (page: Page, heading: Heading): Locator =>
  page.getByRole('checkbox', { name: nameOfSelect(heading), exact: true });

export const selectedBoxes = (page: Page): Locator =>
  page.getByRole('checkbox', { name: /^Select /, checked: true });

export const unselectedBoxes = (page: Page): Locator =>
  page.getByRole('checkbox', { name: /^Select /, checked: false });

export const sheet = (page: Page): Locator => page.getByRole('region', { name: 'Selection', exact: true });

export const countShown = (page: Page, count: number): Locator =>
  sheet(page).getByText(new RegExp(`^${String(count)} selected$`));

export const accountsDisclosure = (page: Page, count: number): Locator =>
  sheet(page).getByRole('button', { name: `${String(count)} accounts`, exact: true });

export const selectAll = (page: Page, count: number): Locator =>
  sheet(page).getByRole('button', { name: `Select all ${String(count)}`, exact: true });

export const clearButton = (page: Page): Locator => sheet(page).getByRole('button', { name: 'Clear', exact: true });

export const actions = (page: Page): Locator => sheet(page).getByRole('group', { name: 'Actions', exact: true });

export const bulkDelete = (page: Page, count: number): Locator =>
  actions(page).getByRole('button', { name: `Delete ${String(count)} selected entries`, exact: true });

export const bulkDeleteDialog = (page: Page, count: number): Locator =>
  page.getByRole('dialog', { name: `Delete ${String(count)} entries?`, exact: true });

export const announcements = (page: Page): Locator => page.locator('[role="status"], [role="alert"]');

export const sheetAnnouncements = (page: Page): Locator =>
  sheet(page).locator('[role="status"], [role="alert"], [aria-live="polite"], [aria-live="assertive"]');

const memoOf = (entry: Locator, heading: Heading): Locator =>
  entry.getByText(heading.memo, { exact: true }).filter({ visible: true }).first();

export const pressOn = (entry: Locator, heading: Heading): Promise<void> => memoOf(entry, heading).click();

export const tapOn = (entry: Locator, heading: Heading): Promise<void> => memoOf(entry, heading).tap();

const emptySpace = async (entry: Locator): Promise<{ readonly x: number; readonly y: number }> => ({
  x: 3,
  y: (await boxOf(entry, 'the Entry')).height - 3,
});

export async function pressEmptySpace(entry: Locator): Promise<void> {
  await entry.click({ position: await emptySpace(entry) });
}

export async function tapEmptySpace(entry: Locator): Promise<void> {
  await entry.tap({ position: await emptySpace(entry) });
}

export async function toggleFromKeyboard(page: Page, heading: Heading): Promise<void> {
  const checkbox = checkboxOf(page, heading);
  await tabTo(page, checkbox);
  await page.keyboard.press('Space');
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
  await expect(sheet(page)).toHaveCount(0);
  await expect(selectedBoxes(page)).toHaveCount(0);
  await expect(entry.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(entry.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  for (const heading of others) await expect(checkboxOf(page, heading)).not.toBeChecked();
}

export async function expectTotal(page: Page, total: string): Promise<void> {
  await expect(sheet(page)).toContainText(amountShown(total));
}

export type Net = readonly [account: string, net: string];

export async function expectNets(page: Page, nets: readonly Net[]): Promise<void> {
  const disclosure = accountsDisclosure(page, nets.length);
  await expect(disclosure).toBeVisible();
  if ((await disclosure.getAttribute('aria-expanded')) !== 'true') await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
  const items = sheet(page).getByRole('listitem');
  await expect(items).toHaveCount(nets.length);
  for (const [index, [account, net]] of nets.entries()) {
    const item = items.nth(index);
    await expect(item).toContainText(account);
    await expect(item).toContainText(amountShown(net));
    await expect(typeTile(item)).toHaveCount(1);
  }
}

export async function expandableEntryStaysSelectable(page: Page, entry: Locator, heading: Heading): Promise<void> {
  const toggle = chevron(entry, heading);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(checkboxOf(page, heading)).toBeChecked();
}
