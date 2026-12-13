import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { amountCell } from './report-tables';
import { reportTable, showReport } from './assets-and-liabilities';
import { boxOf } from './accounts';
import { DAY, deleteListed, editButton, deleteButton, listedHeading, type MultiLineEntry } from './entries';
import { resultFor, results, search } from './entry-search';
import { showStatement, statementTable } from './income-statement';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, ASSETS_AND_LIABILITIES_PATH } from './routes';
import {
  accountsDisclosure,
  actions,
  announcements,
  BULK_COUNT,
  bulkDelete,
  bulkDeleteDialog,
  checkboxOf,
  clearButton,
  countShown,
  ENTRY_SEARCH,
  expandableEntryStaysSelectable,
  expectNets,
  expectNotSelecting,
  expectSelection,
  expectTotal,
  headingOf,
  line,
  openWith,
  PAGE_SIZE,
  pressEmptySpace,
  pressOn,
  selectAll,
  selectedBoxes,
  sheet,
  sheetAnnouncements,
  SURFACES,
  tapEmptySpace,
  tapOn,
  toggleFromKeyboard,
  twoLineOf,
  unselectedBoxes,
  type Surface,
} from './select-entries';
import { BOOKS_OPEN } from './session';
import { expectWithinPhone, PHONE } from './viewport';

const TRANSIT_DAY = '2026-09-16';

const THREE = (run: string) => ({
  first: headingOf(run, 'First'),
  second: headingOf(run, 'Second'),
  third: headingOf(run, 'Third'),
});

for (const surface of SURFACES) {
  test.describe(`selecting Entries in ${surface.name}`, () => {
    test('enters selection mode with an Entry selected when it is clicked outside its links and buttons, or its Select checkbox is used from the keyboard', async ({ page }) => {
      const run = randomUUID();
      const { first, second, third } = THREE(run);
      await openWith(page, surface, [
        twoLineOf(first, 'Food', 'Cash', '1000'),
        twoLineOf(second, 'Food', 'Cash', '2000'),
        twoLineOf(third, 'Food', 'Cash', '3000'),
      ]);
      await expect(sheet(page)).toHaveCount(0);

      await pressOn(surface.entry(page, first), first);
      await expectSelection(page, [first], [second, third]);

      await clearButton(page).click();
      await expectNotSelecting(page, surface.entry(page, first), [first]);

      await pressEmptySpace(surface.entry(page, second));
      await expectSelection(page, [second], [first, third]);

      await clearButton(page).click();
      await expectNotSelecting(page, surface.entry(page, second), [second]);

      await toggleFromKeyboard(page, third);
      await expectSelection(page, [third], [first, second]);
    });

    test('shows an Entry\'s Select checkbox while it holds keyboard focus', async ({ page }) => {
      const run = randomUUID();
      const { first, second } = THREE(run);
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);

      const checkbox = checkboxOf(page, first);
      await checkbox.focus();
      await expect(checkbox).toBeFocused();
      const box = await boxOf(checkbox, 'the focused Select checkbox');
      expect(box.width, 'the focused checkbox is large enough to see').toBeGreaterThanOrEqual(12);
      expect(box.height, 'the focused checkbox is large enough to see').toBeGreaterThanOrEqual(12);
    });

    test('selects and deselects an Entry by pointer and from the keyboard in selection mode, and keeps a Multi-line Entry expandable', async ({ page }) => {
      const run = randomUUID();
      const { first, second, third } = THREE(run);
      const several: MultiLineEntry = {
        ...headingOf(run, 'Several'),
        lines: [
          line('Debit', 'Cash', '10000'),
          line('Debit', 'Food', '2500'),
          line('Credit', 'Salary', '12000'),
          line('Credit', 'Opening balance equity', '500'),
        ],
      };
      await openWith(page, surface, [
        twoLineOf(first, 'Food', 'Cash', '1000'),
        twoLineOf(second, 'Food', 'Cash', '2000'),
        twoLineOf(third, 'Food', 'Cash', '3000'),
        several,
      ]);

      await pressOn(surface.entry(page, first), first);
      await pressOn(surface.entry(page, second), second);
      await expectSelection(page, [first, second], [third, several]);

      await pressOn(surface.entry(page, second), second);
      await expectSelection(page, [first], [second, third, several]);

      await toggleFromKeyboard(page, third);
      await expectSelection(page, [first, third], [second, several]);
      await toggleFromKeyboard(page, third);
      await expectSelection(page, [first], [second, third, several]);

      await pressOn(surface.entry(page, several), several);
      await expectSelection(page, [first, several], [second, third]);
      await expandableEntryStaysSelectable(page, surface.entry(page, several), several);
      await expectSelection(page, [first, several], [second, third]);
    });

    test('offers neither the single Edit and Delete controls nor the Account links to Entry search in selection mode, and offers them again after leaving it', async ({ page }) => {
      const run = randomUUID();
      const { first, second } = THREE(run);
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
      const entry = surface.entry(page, second);
      await expect(editButton(entry)).toBeVisible();
      await expect(deleteButton(entry)).toBeVisible();
      await expect(entry.getByRole('link')).toHaveCount(2);

      await pressOn(surface.entry(page, first), first);
      await expect(sheet(page)).toBeVisible();

      await expect(surface.shown(page).getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
      await expect(surface.shown(page).getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
      await expect(surface.shown(page).getByRole('link')).toHaveCount(0);

      await clearButton(page).click();
      await expect(editButton(entry)).toBeVisible();
      await expect(deleteButton(entry)).toBeVisible();
      await expect(entry.getByRole('link')).toHaveCount(2);
    });

    test('leaves selection mode with nothing selected on Clear, on Escape and when the last Entry is deselected', async ({ page }) => {
      const run = randomUUID();
      const { first, second } = THREE(run);
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
      const entry = surface.entry(page, first);

      await pressOn(entry, first);
      await pressOn(surface.entry(page, second), second);
      await expectSelection(page, [first, second], []);
      await clearButton(page).click();
      await expectNotSelecting(page, entry, [first, second]);

      await pressOn(entry, first);
      await pressOn(surface.entry(page, second), second);
      await expectSelection(page, [first, second], []);
      await page.keyboard.press('Escape');
      await expectNotSelecting(page, entry, [first, second]);

      await pressOn(entry, first);
      await expectSelection(page, [first], [second]);
      await pressOn(entry, first);
      await expectNotSelecting(page, entry, [first, second]);

      await toggleFromKeyboard(page, first);
      await expectSelection(page, [first], [second]);
      await toggleFromKeyboard(page, first);
      await expectNotSelecting(page, entry, [first, second]);
    });

    test('shows the count, the Selection total and each named Account\'s net by Balance direction in Chart of accounts order', async ({ page }) => {
      const run = randomUUID();
      const { first, second, third } = THREE(run);
      await openWith(page, surface, [
        twoLineOf(first, 'Food', 'Cash', '12500'),
        twoLineOf(second, 'Food', 'Credit card payable', '8000'),
        twoLineOf(third, 'Transportation', 'Salary', '900'),
      ]);

      await pressOn(surface.entry(page, first), first);
      await pressOn(surface.entry(page, second), second);
      await expect(countShown(page, 2)).toBeVisible();
      await expectTotal(page, '20,500');
      await expectNets(page, [
        ['Cash', '-12,500'],
        ['Credit card payable', '8,000'],
        ['Food', '20,500'],
      ]);

      await pressOn(surface.entry(page, third), third);
      await expect(countShown(page, 3)).toBeVisible();
      await expectTotal(page, '21,400');
      await expectNets(page, [
        ['Cash', '-12,500'],
        ['Credit card payable', '8,000'],
        ['Salary', '900'],
        ['Food', '20,500'],
        ['Transportation', '900'],
      ]);
    });

    test('lists an Account whose selected lines cancel out with a net of zero', async ({ page }) => {
      const run = randomUUID();
      const { first, second } = THREE(run);
      await openWith(page, surface, [
        twoLineOf(first, 'Bank deposits', 'Cash', '2000'),
        twoLineOf(second, 'Cash', 'Bank deposits', '2000'),
      ]);

      await pressOn(surface.entry(page, first), first);
      await pressOn(surface.entry(page, second), second);
      await expect(countShown(page, 2)).toBeVisible();
      await expectTotal(page, '4,000');
      await expectNets(page, [
        ['Cash', '0'],
        ['Bank deposits', '0'],
      ]);
    });

    test('announces the sheet\'s changes to assistive technology', async ({ page }) => {
      const run = randomUUID();
      const { first, second } = THREE(run);
      await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);

      await pressOn(surface.entry(page, first), first);
      await expect(sheetAnnouncements(page).filter({ hasText: /\b1 selected/ })).toHaveCount(1);
      await pressOn(surface.entry(page, second), second);
      await expect(sheetAnnouncements(page).filter({ hasText: /\b2 selected/ })).toHaveCount(1);
      await expect(sheetAnnouncements(page).filter({ hasText: /\b1 selected/ })).toHaveCount(0);
    });

    test('selects every loaded Entry, keeps the selection when another page loads, and clears it when the page reloads', async ({ page }) => {
      test.slow();
      await surface.openBulk(page, BULK_COUNT);
      await expect(surface.shown(page)).toHaveCount(PAGE_SIZE);

      await surface.shown(page).first().click();
      await expect(countShown(page, 1)).toBeVisible();
      await selectAll(page, PAGE_SIZE).click();
      await expect(countShown(page, PAGE_SIZE)).toBeVisible();
      await expect(unselectedBoxes(page)).toHaveCount(0);
      await expectTotal(page, '60,000');

      await surface.loadNext(page, PAGE_SIZE, BULK_COUNT);
      await expect(countShown(page, PAGE_SIZE)).toBeVisible();
      await expect(selectedBoxes(page)).toHaveCount(PAGE_SIZE);
      await expect(unselectedBoxes(page)).toHaveCount(BULK_COUNT - PAGE_SIZE);

      await selectAll(page, BULK_COUNT).click();
      await expect(countShown(page, BULK_COUNT)).toBeVisible();
      await expect(unselectedBoxes(page)).toHaveCount(0);
      await expectTotal(page, '72,000');

      await page.reload();
      await expect(surface.shown(page).first()).toBeVisible();
      await expect(sheet(page)).toHaveCount(0);
      await expect(selectedBoxes(page)).toHaveCount(0);
    });

    test('deletes the selected Entries after one confirmation naming their count and Selection total, and shows them nowhere afterwards', async ({ page }) => {
      test.slow();
      const run = randomUUID();
      const { first: kept, second: doomed, third: alsoDoomed } = THREE(run);
      await openWith(page, surface, [
        twoLineOf(kept, 'Food', 'Cash', '12500'),
        twoLineOf(doomed, 'Food', 'Cash', '7000'),
        twoLineOf(alsoDoomed, 'Food', 'Credit card payable', '4000'),
      ]);

      await pressOn(surface.entry(page, doomed), doomed);
      await pressOn(surface.entry(page, alsoDoomed), alsoDoomed);
      await bulkDelete(page, 2).click();
      const dialog = bulkDeleteDialog(page, 2);
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(/(?<![\d,.-])11,000(?![\d,.])/);

      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expectSelection(page, [doomed, alsoDoomed], [kept]);
      await expect(surface.entry(page, doomed)).toHaveCount(1);

      await bulkDelete(page, 2).click();
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(dialog).toBeHidden();

      await expect(surface.entry(page, doomed)).toHaveCount(0);
      await expect(surface.entry(page, alsoDoomed)).toHaveCount(0);
      await expect(surface.entry(page, kept)).toHaveCount(1);
      await expect(sheet(page)).toHaveCount(0);
      await expect(selectedBoxes(page)).toHaveCount(0);
      await expect(announcements(page).filter({ hasText: /deleted/i })).not.toHaveCount(0);

      await page.goto('/entries');
      await expect(listedHeading(page, kept)).toHaveCount(1);
      await expect(listedHeading(page, doomed)).toHaveCount(0);
      await expect(listedHeading(page, alsoDoomed)).toHaveCount(0);

      await page.goto(ENTRY_SEARCH_PATH);
      await search(page, {});
      await expect(resultFor(page, kept.memo)).toHaveCount(1);
      await expect(resultFor(page, doomed.memo)).toHaveCount(0);
      await expect(resultFor(page, alsoDoomed.memo)).toHaveCount(0);

      await page.goto(INCOME_STATEMENT_PATH);
      await showStatement(page, BOOKS_OPEN, '2026-12-31');
      await expect(amountCell(statementTable(page, 'Totals'), 'Total expense')).toHaveText('12,500');

      await page.goto(ASSETS_AND_LIABILITIES_PATH);
      await showReport(page, TRANSIT_DAY);
      await expect(amountCell(reportTable(page, 'Totals'), 'Total liabilities')).toHaveText('0');
    });

    test('posts nothing, names the Entry by calendar day and Title and drops it from the selection when a selected Entry was deleted in a second page, and deletes the rest when confirmed again', async ({ page }) => {
      test.slow();
      const run = randomUUID();
      const { first, second, third } = THREE(run);
      const kept = headingOf(run, 'Kept');
      await openWith(page, surface, [
        twoLineOf(kept, 'Food', 'Cash', '500'),
        twoLineOf(first, 'Food', 'Cash', '1000'),
        twoLineOf(second, 'Food', 'Cash', '2000'),
        twoLineOf(third, 'Food', 'Cash', '3000'),
      ]);
      for (const heading of [first, second, third]) await pressOn(surface.entry(page, heading), heading);
      await expect(countShown(page, 3)).toBeVisible();

      const other = await page.context().newPage();
      await other.goto('/entries');
      await deleteListed(listedHeading(other, first));
      await expect(listedHeading(other, first)).toHaveCount(0);

      await bulkDelete(page, 3).click();
      await bulkDeleteDialog(page, 3).getByRole('button', { name: 'Delete', exact: true }).click();

      const refusal = announcements(page).filter({ hasText: DAY }).filter({ hasText: first.title ?? '' });
      await expect(refusal).not.toHaveCount(0);
      await expect(countShown(page, 2)).toBeVisible();
      await expect(page.getByRole('checkbox', { name: new RegExp(`^Select ${DAY} ${first.title ?? ''}$`), checked: true })).toHaveCount(0);

      await other.reload();
      await expect(listedHeading(other, second)).toHaveCount(1);
      await expect(listedHeading(other, third)).toHaveCount(1);
      await other.close();

      await bulkDelete(page, 2).click();
      await bulkDeleteDialog(page, 2).getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(surface.entry(page, second)).toHaveCount(0);
      await expect(surface.entry(page, third)).toHaveCount(0);
      await expect(surface.entry(page, kept)).toHaveCount(1);
      await expect(sheet(page)).toHaveCount(0);
    });
  });
}

test.describe('selecting Entries in Entry search', () => {
  test('keeps the selection when another Search page loads, and clears it when the Search criteria change', async ({ page }) => {
    test.slow();
    await ENTRY_SEARCH.openBulk(page, BULK_COUNT);
    await ENTRY_SEARCH.shown(page).first().click();
    await expect(countShown(page, 1)).toBeVisible();

    await ENTRY_SEARCH.loadNext(page, PAGE_SIZE, BULK_COUNT);
    await expect(countShown(page, 1)).toBeVisible();
    await expect(selectedBoxes(page)).toHaveCount(1);

    await search(page, { memo: 'Bulk 00' });
    await expect(results(page)).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
    await expect(editButton(ENTRY_SEARCH.shown(page).first())).toBeVisible();
  });

  test('counts every line of a selected Entry when the Search criteria name one Account', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = THREE(run);
    await openWith(page, ENTRY_SEARCH, [
      twoLineOf(first, 'Food', 'Cash', '12500'),
      twoLineOf(second, 'Food', 'Credit card payable', '8000'),
      twoLineOf(third, 'Transportation', 'Cash', '3000'),
    ]);
    await search(page, { account: 'Cash' });
    await expect(resultFor(page, first.memo)).toHaveCount(1);
    await expect(resultFor(page, third.memo)).toHaveCount(1);
    await expect(resultFor(page, second.memo)).toHaveCount(0);

    await pressOn(resultFor(page, first.memo), first);
    await expect(countShown(page, 1)).toBeVisible();
    await expectTotal(page, '12,500');
    await expectNets(page, [
      ['Cash', '-12,500'],
      ['Food', '12,500'],
    ]);
    await expect(accountsDisclosure(page, 2)).toBeVisible();
  });
});

test.describe('selecting Entries on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const surface of SURFACES) {
    test(`selects, deselects and deletes Entries in ${surface.name} by touch with the sheet inside the screen`, { tag: '@webkit' }, async ({ page }) => {
      await runTouch(page, surface);
    });
  }
});

async function runTouch(page: Page, surface: Surface): Promise<void> {
  const run = randomUUID();
  const { first, second, third } = THREE(run);
  await openWith(page, surface, [
    twoLineOf(first, 'Food', 'Cash', '1000'),
    twoLineOf(second, 'Food', 'Cash', '2000'),
    twoLineOf(third, 'Food', 'Cash', '3000'),
  ]);

  await tapOn(surface.entry(page, first), first);
  await expectSelection(page, [first], [second, third]);
  await expectWithinPhone(page, sheet(page));

  await tapEmptySpace(surface.entry(page, second));
  await tapOn(surface.entry(page, third), third);
  await expectSelection(page, [first, second, third], []);
  await expectTotal(page, '6,000');

  await tapOn(surface.entry(page, third), third);
  await expectSelection(page, [first, second], [third]);

  await accountsDisclosure(page, 2).tap();
  await expect(sheet(page).getByRole('listitem')).toHaveCount(2);
  await expectWithinPhone(page, sheet(page));

  await expect(actions(page)).toBeVisible();
  await bulkDelete(page, 2).tap();
  const dialog = bulkDeleteDialog(page, 2);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).tap();

  await expect(dialog).toBeHidden();
  await expect(surface.entry(page, first)).toHaveCount(0);
  await expect(surface.entry(page, second)).toHaveCount(0);
  await expect(surface.entry(page, third)).toHaveCount(1);
  await expect(sheet(page)).toHaveCount(0);
  await expect(announcements(page).filter({ hasText: /deleted/i })).not.toHaveCount(0);
}
