import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { chevron, clickEmptySpace, entryMemo, highlightedText, line } from './entry-density';
import { type MultiLineEntry } from './entries';
import { SURFACES } from './entry-surfaces';
import { PHONE } from './viewport';
import {
  announced,
  BULK_COUNT,
  checkboxOf,
  clearButton,
  countShown,
  expectNets,
  expectSelection,
  expectTotal,
  headingOf,
  inShownOrder,
  openWith,
  postedEntries,
  postedOutOfDayOrder,
  selectedBoxes,
  shiftClick,
  toggleFromKeyboard,
} from './select-entries';

for (const surface of SURFACES) {
  test.describe(`selecting a range of Entries in ${surface.name}`, () => {
    const open = async (page: Page) => {
      const placed = postedOutOfDayOrder(randomUUID());
      await openWith(page, surface, postedEntries(placed));
      return inShownOrder(surface, page, placed);
    };

    test('selects every Entry from the last selected to the one Shift+clicked, both included, downwards and upwards', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await entryMemo(surface.entry(page, e1), e1).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

      await clearButton(page).click();
      await entryMemo(surface.entry(page, e4), e4).click();
      await shiftClick(surface.entry(page, e1), e1);
      await expectSelection(page, [e1, e2, e3, e4], [e0, e5]);
    });

    test('selects the same range on Shift+Space on a Select checkbox, downwards and upwards', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await toggleFromKeyboard(page, e1);
      await toggleFromKeyboard(page, e3, 'Shift+Space');
      await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

      await clearButton(page).click();
      await toggleFromKeyboard(page, e4);
      await toggleFromKeyboard(page, e1, 'Shift+Space');
      await expectSelection(page, [e1, e2, e3, e4], [e0, e5]);
    });

    test('keeps Entries selected outside a range, keeps an earlier range when a later one ends nearer, and never deselects on Shift', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await entryMemo(surface.entry(page, e0), e0).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e0, e1, e2, e3], [e4, e5]);

      await shiftClick(surface.entry(page, e1), e1);
      await expectSelection(page, [e0, e1, e2, e3], [e4, e5]);

      await shiftClick(surface.entry(page, e2), e2);
      await expectSelection(page, [e0, e1, e2, e3], [e4, e5]);

      await clearButton(page).click();
      await entryMemo(surface.entry(page, e0), e0).click();
      await entryMemo(surface.entry(page, e5), e5).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e0, e3, e4, e5], [e1, e2]);
    });

    test('never deselects an Entry on Shift+Space', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await toggleFromKeyboard(page, e1);
      await toggleFromKeyboard(page, e3, 'Shift+Space');
      await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

      await toggleFromKeyboard(page, e2, 'Shift+Space');
      await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);
    });

    test('selects the Shift+clicked Entry alone when nothing is selected, or when the last click deselected an Entry, and starts the next range there', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await shiftClick(surface.entry(page, e2), e2);
      await expectSelection(page, [e2], [e0, e1, e3, e4, e5]);
      await shiftClick(surface.entry(page, e4), e4);
      await expectSelection(page, [e2, e3, e4], [e0, e1, e5]);

      await clearButton(page).click();
      await entryMemo(surface.entry(page, e0), e0).click();
      await entryMemo(surface.entry(page, e1), e1).click();
      await entryMemo(surface.entry(page, e1), e1).click();
      await expectSelection(page, [e0], [e1, e2, e3, e4, e5]);
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e0, e3], [e1, e2, e4, e5]);
      await shiftClick(surface.entry(page, e5), e5);
      await expectSelection(page, [e0, e3, e4, e5], [e1, e2]);
    });

    test('selects the Shift+clicked Entry alone after Clear, and starts the next range there', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await entryMemo(surface.entry(page, e1), e1).click();
      await clearButton(page).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e3], [e0, e1, e2, e4, e5]);
      await shiftClick(surface.entry(page, e5), e5);
      await expectSelection(page, [e3, e4, e5], [e0, e1, e2]);
    });

    test('selects the Shift+Space Entry alone when nothing is selected, or when the last Space deselected an Entry, and starts the next range there', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await toggleFromKeyboard(page, e2, 'Shift+Space');
      await expectSelection(page, [e2], [e0, e1, e3, e4, e5]);

      await clearButton(page).click();
      await toggleFromKeyboard(page, e0);
      await toggleFromKeyboard(page, e1);
      await toggleFromKeyboard(page, e1);
      await expectSelection(page, [e0], [e1, e2, e3, e4, e5]);
      await toggleFromKeyboard(page, e3, 'Shift+Space');
      await expectSelection(page, [e0, e3], [e1, e2, e4, e5]);
      await toggleFromKeyboard(page, e5, 'Shift+Space');
      await expectSelection(page, [e0, e3, e4, e5], [e1, e2]);
    });

    test('drops the range start when an Entry other than the start is deselected', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await entryMemo(surface.entry(page, e0), e0).click();
      await entryMemo(surface.entry(page, e1), e1).click();
      await entryMemo(surface.entry(page, e0), e0).click();
      await expectSelection(page, [e1], [e0, e2, e3, e4, e5]);
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e1, e3], [e0, e2, e4, e5]);
    });

    test('selects no range when Shift+click lands on a control of an Entry', async ({ page }) => {
      const run = randomUUID();
      const [single] = postedOutOfDayOrder(run);
      const several: MultiLineEntry = {
        ...headingOf(run, 'Several'),
        lines: [
          line('Debit', 'Cash', '10000'),
          line('Debit', 'Food', '2500'),
          line('Credit', 'Salary', '12000'),
          line('Credit', 'Opening balance equity', '500'),
        ],
      };
      if (single === undefined) throw new Error('an Entry is posted');
      await openWith(page, surface, [...postedEntries([single]), several]);
      await entryMemo(surface.entry(page, single), single).click();
      await expectSelection(page, [single], [several]);

      await page.setViewportSize(PHONE);
      const toggle = chevron(surface.entry(page, several), several);
      await toggle.click({ modifiers: ['Shift'] });
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expectSelection(page, [single], [several]);
    });

    test('follows a range in the count, the Selection total, the Account nets and the announcement', async ({ page }) => {
      const [e0, e1, e2, e3] = await open(page);
      await entryMemo(surface.entry(page, e0), e0).click();
      await shiftClick(surface.entry(page, e2), e2);
      await expect(countShown(page, 3)).toBeVisible();
      const total = (e0.amount + e1.amount + e2.amount).toLocaleString('en-US');
      await expectTotal(page, total);
      await expectNets(page, [
        ['Cash', `-${total}`],
        ['Food', total],
      ]);
      await expect(announced(page, /\b3 selected/)).not.toHaveCount(0);
      await expect(checkboxOf(page, e1)).toBeChecked();
      await expect(checkboxOf(page, e3)).not.toBeChecked();
    });

    test('leaves no text highlighted after Shift+click', async ({ page }) => {
      const [e0, , , e3] = await open(page);
      await entryMemo(surface.entry(page, e0), e0).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expect(countShown(page, 4)).toBeVisible();
      expect(await highlightedText(page)).toBe('');
    });

    test('toggles one Entry on a plain click and a plain Space after a range', async ({ page }) => {
      const [e0, e1, e2, e3, e4, e5] = await open(page);
      await entryMemo(surface.entry(page, e1), e1).click();
      await shiftClick(surface.entry(page, e3), e3);
      await expectSelection(page, [e1, e2, e3], [e0, e4, e5]);

      await entryMemo(surface.entry(page, e2), e2).click();
      await expectSelection(page, [e1, e3], [e0, e2, e4, e5]);

      await toggleFromKeyboard(page, e5);
      await expectSelection(page, [e1, e3, e5], [e0, e2, e4]);
      await toggleFromKeyboard(page, e5);
      await expectSelection(page, [e1, e3], [e0, e2, e4, e5]);
    });

    test('reaches into a page loaded after its first Entry was selected', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, BULK_COUNT);
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);
      await clickEmptySpace(surface.shown(page).nth(2));
      await expect(countShown(page, 1)).toBeVisible();
      await expect(surface.shown(page)).toHaveCount(surface.pageSize);

      await surface.loadNext(page, surface.pageSize, BULK_COUNT);
      await clickEmptySpace(surface.shown(page).nth(surface.pageSize + 2), ['Shift']);
      await expect(countShown(page, surface.pageSize + 1)).toBeVisible();
      await expect(selectedBoxes(page)).toHaveCount(surface.pageSize + 1);
    });
  });
}
