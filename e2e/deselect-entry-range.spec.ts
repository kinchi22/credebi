import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickEmptySpace, entryMemo, highlightedText } from './entry-density';
import { deleteListed, listedHeading, type Heading } from './entries';
import { ENTRY_LOG, ENTRY_SEARCH, type Surface } from './entry-surfaces';
import {
  announced,
  BULK_COUNT,
  checkboxOf,
  clearButton,
  confirmBulkDelete,
  countShown,
  expectNets,
  expectNotSelecting,
  expectSelection,
  expectTotal,
  inShownOrder,
  openWith,
  postedEntries,
  postedOutOfDayOrder,
  selectAll,
  selectedBoxes,
  sheet,
  shiftClick,
  toggleFromKeyboard,
} from './select-entries';

type Mode = {
  readonly name: string;
  readonly plain: (page: Page, surface: Surface, heading: Heading) => Promise<void>;
  readonly shift: (page: Page, surface: Surface, heading: Heading) => Promise<void>;
  readonly plainOn: (target: Locator) => Promise<void>;
  readonly shiftOn: (page: Page, target: Locator) => Promise<void>;
};

const SHIFT_CLICK: Mode = {
  name: 'Shift+click',
  plain: (page, surface, heading) => entryMemo(surface.entry(page, heading), heading).click(),
  shift: (page, surface, heading) => shiftClick(surface.entry(page, heading), heading),
  plainOn: (target) => clickEmptySpace(target),
  shiftOn: (_page, target) => clickEmptySpace(target, ['Shift']),
};

const SHIFT_SPACE: Mode = {
  name: 'Shift+Space',
  plain: (page, _surface, heading) => toggleFromKeyboard(page, heading),
  shift: (page, _surface, heading) => toggleFromKeyboard(page, heading, 'Shift+Space'),
  plainOn: async (target) => {
    await target.getByRole('checkbox').focus();
    await target.page().keyboard.press('Space');
  },
  shiftOn: async (page, target) => {
    await target.getByRole('checkbox').focus();
    await page.keyboard.press('Shift+Space');
  },
};

function testRangeWiring(surface: Surface, mode: Mode): void {
  const open = async (page: Page) => {
    const placed = postedOutOfDayOrder(randomUUID());
    await openWith(page, surface, postedEntries(placed));
    return inShownOrder(surface, page, placed);
  };
  const plain = (page: Page, heading: Heading) => mode.plain(page, surface, heading);
  const shift = (page: Page, heading: Heading) => mode.shift(page, surface, heading);

  test('deselects every Entry from the deselected one to the one activated, both included, downwards and upwards', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e0);
    await selectAll(page, 6).click();
    await expectSelection(page, [e0, e1, e2, e3, e4, e5], []);
    await plain(page, e1);
    await expectSelection(page, [e0, e2, e3, e4, e5], [e1]);
    await shift(page, e3);
    await expectSelection(page, [e0, e4, e5], [e1, e2, e3]);

    await clearButton(page).click();
    await plain(page, e4);
    await selectAll(page, 6).click();
    await plain(page, e4);
    await expectSelection(page, [e0, e1, e2, e3, e5], [e4]);
    await shift(page, e1);
    await expectSelection(page, [e0, e5], [e1, e2, e3, e4]);
  });
}

function testRangeRules(surface: Surface, mode: Mode): void {
  const open = async (page: Page) => {
    const placed = postedOutOfDayOrder(randomUUID());
    await openWith(page, surface, postedEntries(placed));
    return inShownOrder(surface, page, placed);
  };
  const plain = (page: Page, heading: Heading) => mode.plain(page, surface, heading);
  const shift = (page: Page, heading: Heading) => mode.shift(page, surface, heading);

  test('keeps Entries outside the range as they were, and leaves an unselected Entry within it unselected', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    for (const heading of [e0, e1, e3, e4, e5]) await plain(page, heading);
    await expectSelection(page, [e0, e1, e3, e4, e5], [e2]);
    await plain(page, e1);
    await shift(page, e4);
    await expectSelection(page, [e0, e5], [e1, e2, e3, e4]);
  });

  test('starts the next range at the end of the last and deselects too, until a plain click or Space selects an Entry', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e0);
    await selectAll(page, 6).click();
    await plain(page, e0);
    await shift(page, e2);
    await expectSelection(page, [e3, e4, e5], [e0, e1, e2]);
    await shift(page, e4);
    await expectSelection(page, [e5], [e0, e1, e2, e3, e4]);

    await plain(page, e1);
    await expectSelection(page, [e1, e5], [e0, e2, e3, e4]);
    await shift(page, e3);
    await expectSelection(page, [e1, e2, e3, e5], [e0, e4]);
  });

  test('ends selection mode when a range leaves nothing selected', async ({ page }) => {
    const [e0, e1, e2, e3] = await open(page);
    for (const heading of [e0, e1, e2]) await plain(page, heading);
    await expectSelection(page, [e0, e1, e2], [e3]);
    await plain(page, e0);
    await shift(page, e2);
    await expectNotSelecting(page, surface.entry(page, e3), [e0, e1, e2, e3]);
  });

  test('selects the activated Entry alone once nothing is selected, whatever emptied the selection, and starts the next range there', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e0);
    await plain(page, e0);
    await expectNotSelecting(page, surface.entry(page, e0), [e1, e2, e3, e4, e5]);
    await shift(page, e2);
    await expectSelection(page, [e2], [e0, e1, e3, e4, e5]);
    await shift(page, e4);
    await expectSelection(page, [e2, e3, e4], [e0, e1, e5]);

    await plain(page, e3);
    await shift(page, e2);
    await expectSelection(page, [e4], [e0, e1, e2, e3, e5]);
    await shift(page, e4);
    await expectNotSelecting(page, surface.entry(page, e0), [e0, e1, e2, e3, e4, e5]);
    await shift(page, e1);
    await expectSelection(page, [e1], [e0, e2, e3, e4, e5]);
    await shift(page, e3);
    await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

    await clearButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e5);
    await expectSelection(page, [e5], [e0, e1, e2, e3, e4]);
    await shift(page, e4);
    await expectSelection(page, [e4, e5], [e0, e1, e2, e3]);

    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e0);
    await expectSelection(page, [e0], [e1, e2, e3, e4, e5]);
    await shift(page, e1);
    await expectSelection(page, [e0, e1], [e2, e3, e4, e5]);

    await confirmBulkDelete(page, 2);
    await expect(surface.entry(page, e0)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e3);
    await expectSelection(page, [e3], [e2, e4, e5]);
    await shift(page, e5);
    await expectSelection(page, [e3, e4, e5], [e2]);
  });

  test('selects the activated Entry alone and starts the next range there when Clear, Escape or a delete emptied a selection whose range start was deselected', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e0);
    await plain(page, e1);
    await plain(page, e1);
    await expectSelection(page, [e0], [e1, e2, e3, e4, e5]);
    await clearButton(page).click();
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e5);
    await expectSelection(page, [e5], [e0, e1, e2, e3, e4]);
    await shift(page, e4);
    await expectSelection(page, [e4, e5], [e0, e1, e2, e3]);

    await plain(page, e4);
    await plain(page, e5);
    await expect(sheet(page)).toHaveCount(0);
    await plain(page, e0);
    await plain(page, e1);
    await plain(page, e1);
    await expectSelection(page, [e0], [e1, e2, e3, e4, e5]);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e2);
    await expectSelection(page, [e2], [e0, e1, e3, e4, e5]);
    await shift(page, e3);
    await expectSelection(page, [e2, e3], [e0, e1, e4, e5]);

    await plain(page, e4);
    await plain(page, e4);
    await expectSelection(page, [e2, e3], [e0, e1, e4, e5]);
    await confirmBulkDelete(page, 2);
    await expect(surface.entry(page, e2)).toHaveCount(0);
    await expect(surface.entry(page, e3)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
    await shift(page, e4);
    await expectSelection(page, [e4], [e0, e1, e5]);
    await shift(page, e5);
    await expectSelection(page, [e4, e5], [e0, e1]);
  });

  test('deselects the range from an Entry deselected before Select all was used', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e1);
    await plain(page, e2);
    await plain(page, e1);
    await expectSelection(page, [e2], [e0, e1, e3, e4, e5]);
    await selectAll(page, 6).click();
    await expectSelection(page, [e0, e1, e2, e3, e4, e5], []);
    await shift(page, e4);
    await expectSelection(page, [e0, e5], [e1, e2, e3, e4]);
  });

  test('selects the activated Entry alone, keeping other selected Entries, when the deselected Entry a range would start at has left the list, and starts the next range there', async ({
    page,
  }) => {
    test.slow();
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    for (const heading of [e0, e1, e2, e3]) await plain(page, heading);
    await plain(page, e0);
    await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

    const other = await page.context().newPage();
    await other.goto('/entries');
    await deleteListed(listedHeading(other, e0));
    await expect(listedHeading(other, e0)).toHaveCount(0);
    await deleteListed(listedHeading(other, e1));
    await expect(listedHeading(other, e1)).toHaveCount(0);
    await other.close();

    await confirmBulkDelete(page, 3);
    await expect(surface.entry(page, e0)).toHaveCount(0);
    await expect(surface.entry(page, e1)).toHaveCount(0);
    await expectSelection(page, [e2, e3], [e4, e5]);

    await shift(page, e5);
    await expectSelection(page, [e2, e3, e5], [e4]);
    await shift(page, e4);
    await expectSelection(page, [e2, e3, e4, e5], []);
  });

  test('follows a range that deselects in the count, the Selection total, the Account nets and the announcement, and highlights no text', async ({ page }) => {
    const [e0, e1, e2, e3, e4, e5] = await open(page);
    await plain(page, e0);
    await selectAll(page, 6).click();
    await expect(countShown(page, 6)).toBeVisible();
    await plain(page, e1);
    await shift(page, e3);
    await expect(countShown(page, 3)).toBeVisible();
    const total = (e0.amount + e4.amount + e5.amount).toLocaleString('en-US');
    await expectTotal(page, total);
    await expectNets(page, [
      ['Cash', `-${total}`],
      ['Food', total],
    ]);
    await expect(announced(page, /\b3 selected/)).not.toHaveCount(0);
    await expect(checkboxOf(page, e2)).not.toBeChecked();
    await expect(checkboxOf(page, e4)).toBeChecked();
    expect(await highlightedText(page)).toBe('');
  });
}

function testRangeAcrossPages(surface: Surface, mode: Mode): void {
  test('reaches into a page loaded after its first Entry was deselected', async ({ page }) => {
    test.slow();
    const at = (index: number) => surface.shown(page).nth(index);
    await surface.openBulk(page, BULK_COUNT);
    await expect(surface.shown(page)).toHaveCount(surface.pageSize);
    await clickEmptySpace(at(2));
    await expect(countShown(page, 1)).toBeVisible();
    await selectAll(page, surface.pageSize).click();
    await expect(countShown(page, surface.pageSize)).toBeVisible();
    await mode.plainOn(at(2));
    await expect(countShown(page, surface.pageSize - 1)).toBeVisible();

    await surface.loadNext(page, surface.pageSize, BULK_COUNT);
    await selectAll(page, BULK_COUNT).click();
    await expect(countShown(page, BULK_COUNT)).toBeVisible();
    await mode.shiftOn(page, at(surface.pageSize + 2));
    await expect(countShown(page, BULK_COUNT - surface.pageSize - 1)).toBeVisible();
    await expect(selectedBoxes(page)).toHaveCount(BULK_COUNT - surface.pageSize - 1);
  });
}

function describeRange(surface: Surface, mode: Mode, tests: readonly ((surface: Surface, mode: Mode) => void)[]): void {
  test.describe(`deselecting a range of Entries in ${surface.name} by ${mode.name}`, () => {
    for (const each of tests) each(surface, mode);
  });
}

describeRange(ENTRY_LOG, SHIFT_CLICK, [testRangeWiring, testRangeRules, testRangeAcrossPages]);
describeRange(ENTRY_LOG, SHIFT_SPACE, [testRangeWiring]);
describeRange(ENTRY_SEARCH, SHIFT_CLICK, [testRangeWiring, testRangeAcrossPages]);
