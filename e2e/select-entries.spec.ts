import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { bottom, boxOf } from './accounts';
import { reportTable, showReport } from './assets-and-liabilities';
import {
  ADD_ENTRY_NAME,
  ADDING_NAME,
  amountShown,
  DAY,
  deleteListed,
  entryForm,
  entryMenuButton,
  fillTwoLineEntry,
  listedHeading,
  submit,
  type Heading,
  type MultiLineEntry,
} from './entries';
import {
  amountIn,
  chevron,
  clickEmptySpace,
  entryDate,
  entryMemo,
  entryTitle,
  entryTotal,
  line,
  sideName,
  tapEmptySpace,
} from './entry-density';
import { resultFor, results, search } from './entry-search';
import { COLD_VISIT_TODAY, ENTRY_LOG, ENTRY_SEARCH, ENTRY_SEARCH_COLD_VISIT, SURFACES, type Surface } from './entry-surfaces';
import { showStatement, statementTable } from './income-statement';
import { amountCell } from './report-tables';
import {
  abortServerActions,
  ASSETS_AND_LIABILITIES_PATH,
  ENTRIES_PATH,
  ENTRY_SEARCH_PATH,
  holdServerActions,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_WITHOUT_QUERY,
} from './routes';
import {
  accountsDisclosure,
  actions,
  announced,
  BULK_COUNT,
  bulkDelete,
  bulkDeleteDialog,
  checkboxOf,
  clearButton,
  confirmBulkDelete,
  countShown,
  entries3,
  expandKeepsSelection,
  expectNets,
  expectNotSelecting,
  expectSelection,
  expectTotal,
  headingOf,
  openWith,
  reachByKeyboard,
  selectAll,
  selectedBoxes,
  sheet,
  toggleFromKeyboard,
  twoLineOf,
  unselectedBoxes,
} from './select-entries';
import { BOOKS_OPEN } from './session';
import { linkTo, sidebar } from './sidebar';
import { expectWithinPhone, PHONE, scrollToEnd, WIDE } from './viewport';

const REPORT_DAY = '2026-10-01';

const SEVERAL_LINES = [
  line('Debit', 'Cash', '10000'),
  line('Debit', 'Food', '2500'),
  line('Credit', 'Salary', '12000'),
  line('Credit', 'Opening balance equity', '500'),
];

function testSelectionWiring(surface: Surface): void {
  test('enters selection mode with an Entry selected when it is clicked outside its links and buttons, or its Select checkbox is used from the keyboard', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(first, 'Food', 'Cash', '1000'),
      twoLineOf(second, 'Food', 'Cash', '2000'),
      twoLineOf(third, 'Food', 'Cash', '3000'),
    ]);
    await expect(sheet(page)).toHaveCount(0);

    await entryMemo(surface.entry(page, first), first).click();
    await expectSelection(page, [first], [second, third]);

    await clearButton(page).click();
    await expectNotSelecting(page, surface.entry(page, first), [first]);

    await clickEmptySpace(surface.entry(page, second));
    await expectSelection(page, [second], [first, third]);

    await clearButton(page).click();
    await expectNotSelecting(page, surface.entry(page, second), [second]);

    await toggleFromKeyboard(page, third);
    await expectSelection(page, [third], [first, second]);
  });

  test('selects every loaded Entry, keeps the selection when another page loads, and clears it when the page reloads or is left and returned to', async ({ page }) => {
    test.slow();
    await surface.openBulk(page, BULK_COUNT);
    await expect(surface.shown(page)).toHaveCount(surface.pageSize);

    await clickEmptySpace(surface.shown(page).first());
    await expect(countShown(page, 1)).toBeVisible();
    await selectAll(page, surface.pageSize).click();
    await expect(countShown(page, surface.pageSize)).toBeVisible();
    await expect(unselectedBoxes(page)).toHaveCount(0);
    await expectTotal(page, '60,000');

    await surface.loadNext(page, surface.pageSize, BULK_COUNT);
    await expect(countShown(page, surface.pageSize)).toBeVisible();
    await expect(selectedBoxes(page)).toHaveCount(surface.pageSize);
    await expect(unselectedBoxes(page)).toHaveCount(BULK_COUNT - surface.pageSize);

    await selectAll(page, BULK_COUNT).click();
    await expect(countShown(page, BULK_COUNT)).toBeVisible();
    await expect(unselectedBoxes(page)).toHaveCount(0);
    await expectTotal(page, '72,000');

    await page.reload();
    await expect(surface.shown(page).first()).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);

    await clickEmptySpace(surface.shown(page).first());
    await expect(countShown(page, 1)).toBeVisible();
    await linkTo(sidebar(page), INCOME_STATEMENT_PATH).click();
    await expect(page).toHaveURL(INCOME_STATEMENT_WITHOUT_QUERY);
    await expect(page.getByRole('heading', { level: 1, name: 'Income statement', exact: true })).toBeVisible();
    await page.goBack();
    await expect(surface.shown(page).first()).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
  });

  test('deletes the selected Entries after one confirmation naming their count and Selection total, and shows them nowhere afterwards', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first: kept, second: doomed, third: alsoDoomed } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(kept, 'Food', 'Cash', '12500'),
      twoLineOf(doomed, 'Food', 'Cash', '7000'),
      twoLineOf(alsoDoomed, 'Food', 'Credit card payable', '4000'),
    ]);

    await entryMemo(surface.entry(page, doomed), doomed).click();
    await entryMemo(surface.entry(page, alsoDoomed), alsoDoomed).click();
    await bulkDelete(page, 2).click();
    const dialog = bulkDeleteDialog(page, 2);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(amountShown('11,000'));

    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expectSelection(page, [doomed, alsoDoomed], [kept]);
    await expect(surface.entry(page, doomed)).toHaveCount(1);

    await bulkDelete(page, 2).click();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect(surface.entry(page, kept)).toHaveCount(1);
    await expect(surface.entry(page, doomed)).toHaveCount(0);
    await expect(surface.entry(page, alsoDoomed)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
    await expect(announced(page, /deleted/i)).not.toHaveCount(0);
    await expect(surface.heading(page)).toBeFocused();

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
    await expect(amountCell(statementTable(page, 'Totals'), 'Total expenses')).toHaveText('12,500');

    await page.goto(ASSETS_AND_LIABILITIES_PATH);
    await showReport(page, REPORT_DAY);
    await expect(amountCell(reportTable(page, 'Totals'), 'Total liabilities')).toHaveText('0');
  });

  test('posts nothing, announces the refusal, closes the Selection sheet and focuses the page heading when every selected Entry was deleted in a second page', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(first, 'Food', 'Cash', '1000'),
      twoLineOf(second, 'Food', 'Cash', '2000'),
      twoLineOf(third, 'Food', 'Cash', '3000'),
    ]);
    for (const heading of [first, second]) await entryMemo(surface.entry(page, heading), heading).click();
    await expect(countShown(page, 2)).toBeVisible();

    const other = await page.context().newPage();
    await other.goto('/entries');
    for (const heading of [first, second]) {
      await deleteListed(listedHeading(other, heading));
      await expect(listedHeading(other, heading)).toHaveCount(0);
    }

    await confirmBulkDelete(page, 2);

    await expect(announced(page, /Nothing was deleted/)).not.toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
    await expect(surface.heading(page)).toBeFocused();
    await expect(surface.entry(page, third)).toHaveCount(1);

    await other.reload();
    await expect(listedHeading(other, third)).toHaveCount(1);
    await other.close();

    await page.goto(INCOME_STATEMENT_PATH);
    await showStatement(page, BOOKS_OPEN, '2026-12-31');
    await expect(amountCell(statementTable(page, 'Totals'), 'Total expenses')).toHaveText('3,000');
  });

  test('posts nothing, names the Entry by calendar day and Title and drops it from the selection when a selected Entry was deleted in a second page, and deletes the rest when confirmed again', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    const kept = headingOf(run, 'Kept');
    await openWith(page, surface, [
      twoLineOf(kept, 'Food', 'Cash', '500'),
      twoLineOf(first, 'Food', 'Cash', '1000'),
      twoLineOf(second, 'Food', 'Cash', '2000'),
      twoLineOf(third, 'Food', 'Cash', '3000'),
    ]);
    for (const heading of [first, second, third]) await entryMemo(surface.entry(page, heading), heading).click();
    await expect(countShown(page, 3)).toBeVisible();

    const other = await page.context().newPage();
    await other.goto('/entries');
    await deleteListed(listedHeading(other, first));
    await expect(listedHeading(other, first)).toHaveCount(0);

    await confirmBulkDelete(page, 3);

    await expect(announced(page, DAY).filter({ hasText: first.title ?? '' })).not.toHaveCount(0);
    await expect(countShown(page, 2)).toBeVisible();
    await expect(selectedBoxes(page)).toHaveCount(2);
    await expect(checkboxOf(page, second)).toBeChecked();
    await expect(checkboxOf(page, third)).toBeChecked();

    await other.reload();
    await expect(listedHeading(other, second)).toHaveCount(1);
    await expect(listedHeading(other, third)).toHaveCount(1);
    await other.close();

    await confirmBulkDelete(page, 2);
    await expect(surface.entry(page, kept)).toHaveCount(1);
    await expect(surface.entry(page, second)).toHaveCount(0);
    await expect(surface.entry(page, third)).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
  });
}

function testSelectionRules(surface: Surface): void {
  test('shows an Entry\'s Select checkbox when it is reached from the keyboard', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);

    const checkbox = checkboxOf(page, first);
    await reachByKeyboard(page, checkbox);
    const box = await boxOf(checkbox, 'the focused Select checkbox');
    expect(box.width, 'the focused checkbox is large enough to see').toBeGreaterThanOrEqual(8);
    expect(box.height, 'the focused checkbox is large enough to see').toBeGreaterThanOrEqual(8);
  });

  test('shows a pointer cursor over an Entry, and selects it without expanding it when its date, Title, memo, total or empty space is clicked', async ({ page }) => {
    const run = randomUUID();
    const several: MultiLineEntry = { ...headingOf(run, 'Several'), lines: SEVERAL_LINES };
    await openWith(page, surface, [several]);
    const entry = surface.entry(page, several);
    await expect(entry).toHaveCSS('cursor', 'pointer');

    for (const target of [
      entryDate(entry, several),
      entryTitle(entry, { ...several, title: several.title ?? '' }),
      entryMemo(entry, several),
      entryTotal(entry),
    ]) {
      await expect(target).toHaveCSS('cursor', 'pointer');
      await target.click();
      await expect(checkboxOf(page, several)).toBeChecked();
      await target.click();
      await expect(checkboxOf(page, several)).not.toBeChecked();
    }
    await clickEmptySpace(entry);
    await expect(checkboxOf(page, several)).toBeChecked();
    await page.setViewportSize(PHONE);
    await expect(chevron(entry, several)).toHaveAttribute('aria-expanded', 'false');
  });

  test('selects an expanded Entry without collapsing it when its date, Title, memo, total, a Side name, an amount or empty space is clicked', async ({ page }) => {
    const run = randomUUID();
    const several: MultiLineEntry = { ...headingOf(run, 'Several'), lines: SEVERAL_LINES };
    await openWith(page, surface, [several]);
    const entry = surface.entry(page, several);
    await page.setViewportSize(PHONE);
    await chevron(entry, several).click();
    await expect(chevron(entry, several)).toHaveAttribute('aria-expanded', 'true');
    for (const target of [sideName(entry, 'Debit'), sideName(entry, 'Credit')]) {
      await expect(target).toHaveCSS('cursor', 'pointer');
      await target.click();
      await expect(checkboxOf(page, several)).toBeChecked();
      await target.click();
      await expect(checkboxOf(page, several)).not.toBeChecked();
    }
    await page.setViewportSize(WIDE);

    for (const target of [
      entryMemo(entry, several),
      entryTotal(entry),
      amountIn(entry, { side: 'Debit', name: 'Cash', amount: '10,000' }),
    ]) {
      await expect(target).toHaveCSS('cursor', 'pointer');
      await target.click();
      await expect(checkboxOf(page, several)).toBeChecked();
      await target.click();
      await expect(checkboxOf(page, several)).not.toBeChecked();
    }
    await clickEmptySpace(entry);
    await expect(checkboxOf(page, several)).toBeChecked();
    await page.setViewportSize(PHONE);
    await expect(chevron(entry, several)).toHaveAttribute('aria-expanded', 'true');
  });

  test('selects an Entry that does not expand, offering it no chevron, when its body is clicked', async ({ page }) => {
    const run = randomUUID();
    const { first } = entries3(run);
    const several: MultiLineEntry = { ...headingOf(run, 'Several'), lines: SEVERAL_LINES };
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), several], PHONE);
    const entry = surface.entry(page, first);
    await expect(chevron(surface.entry(page, several), several)).toBeVisible();

    await entryMemo(entry, first).click();
    await expectSelection(page, [first], []);
    await expect(chevron(entry, first)).toHaveCount(0);
    await expect(entry.getByRole('button')).toHaveCount(0);

    await clickEmptySpace(entry);
    await expectNotSelecting(page, entry, [first]);
    await expect(chevron(entry, first)).toHaveCount(0);
  });

  test('selects and deselects an Entry by pointer and from the keyboard in selection mode, and keeps a Multi-line Entry expandable', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    const several: MultiLineEntry = { ...headingOf(run, 'Several'), lines: SEVERAL_LINES };
    await openWith(page, surface, [
      twoLineOf(first, 'Food', 'Cash', '1000'),
      twoLineOf(second, 'Food', 'Cash', '2000'),
      twoLineOf(third, 'Food', 'Cash', '3000'),
      several,
    ]);

    await entryMemo(surface.entry(page, first), first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expectSelection(page, [first, second], [third, several]);

    await entryMemo(surface.entry(page, second), second).click();
    await expectSelection(page, [first], [second, third, several]);

    await toggleFromKeyboard(page, third);
    await expectSelection(page, [first, third], [second, several]);
    await toggleFromKeyboard(page, third);
    await expectSelection(page, [first], [second, third, several]);

    await entryMemo(surface.entry(page, several), several).click();
    await expectSelection(page, [first, several], [second, third]);
    await page.setViewportSize(PHONE);
    await expandKeepsSelection(page, surface.entry(page, several), several);
    await expectSelection(page, [first, several], [second, third]);
  });

  test('offers neither the Entry menu button nor the Account links to Entry search in selection mode, and offers them again after leaving it', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
    const entry = surface.entry(page, second);
    await expect(entryMenuButton(entry)).toBeVisible();
    await expect(entry.getByRole('link')).toHaveCount(2);

    await entryMemo(surface.entry(page, first), first).click();
    await expect(sheet(page)).toBeVisible();

    await expect(entryMenuButton(surface.shown(page))).toHaveCount(0);
    await expect(surface.shown(page).getByRole('link')).toHaveCount(0);

    await clearButton(page).click();
    await expect(entryMenuButton(entry)).toBeVisible();
    await expect(entry.getByRole('link')).toHaveCount(2);
  });

  test('leaves selection mode with nothing selected on Clear, on Escape and when the last Entry is deselected', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
    const entry = surface.entry(page, first);

    await entryMemo(entry, first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expectSelection(page, [first, second], []);
    await clearButton(page).click();
    await expectNotSelecting(page, entry, [first, second]);

    await entryMemo(entry, first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expectSelection(page, [first, second], []);
    await page.keyboard.press('Escape');
    await expectNotSelecting(page, entry, [first, second]);

    await entryMemo(entry, first).click();
    await expectSelection(page, [first], [second]);
    await entryMemo(entry, first).click();
    await expectNotSelecting(page, entry, [first, second]);

    await toggleFromKeyboard(page, first);
    await expectSelection(page, [first], [second]);
    await toggleFromKeyboard(page, first);
    await expectNotSelecting(page, entry, [first, second]);
  });

  test('shows the count, the Selection total and each named Account\'s net by Balance direction in Chart of accounts order', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(first, 'Food', 'Cash', '12500'),
      twoLineOf(second, 'Food', 'Credit card payable', '8000'),
    ]);

    await entryMemo(surface.entry(page, first), first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expect(countShown(page, 2)).toBeVisible();
    await expectTotal(page, '20,500');
    await expectNets(page, [
      ['Cash', '-12,500'],
      ['Credit card payable', '8,000'],
      ['Food', '20,500'],
    ]);
  });

  test('lists Accounts of several types with their nets in Chart of accounts order', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(first, 'Food', 'Cash', '12500'),
      twoLineOf(second, 'Food', 'Credit card payable', '8000'),
      twoLineOf(third, 'Transportation', 'Salary', '900'),
    ]);

    for (const heading of [first, second, third]) await entryMemo(surface.entry(page, heading), heading).click();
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
    const { first, second } = entries3(run);
    await openWith(page, surface, [
      twoLineOf(first, 'Bank deposits', 'Cash', '2000'),
      twoLineOf(second, 'Cash', 'Bank deposits', '2000'),
    ]);

    await entryMemo(surface.entry(page, first), first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expect(countShown(page, 2)).toBeVisible();
    await expectTotal(page, '4,000');
    await expectNets(page, [
      ['Cash', '0'],
      ['Bank deposits', '0'],
    ]);
  });

  test('announces the sheet\'s changes to assistive technology', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);

    await entryMemo(surface.entry(page, first), first).click();
    await expect(announced(page, /\b1 selected/)).not.toHaveCount(0);
    await entryMemo(surface.entry(page, second), second).click();
    await expect(announced(page, /\b2 selected/)).not.toHaveCount(0);
    await expect(announced(page, /\b1 selected/)).toHaveCount(0);
  });

  test('posts nothing, keeps the selection and says the delete failed when the delete fails for another reason', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [twoLineOf(first, 'Food', 'Cash', '1000'), twoLineOf(second, 'Food', 'Cash', '2000')]);
    await entryMemo(surface.entry(page, first), first).click();
    await entryMemo(surface.entry(page, second), second).click();
    await expect(countShown(page, 2)).toBeVisible();

    const failure = await abortServerActions(page, surface.path);
    await confirmBulkDelete(page, 2);

    await expect(announced(page, /fail/i)).not.toHaveCount(0);
    await expectSelection(page, [first, second], []);
    await expect(surface.entry(page, first)).toHaveCount(1);
    await expect(surface.entry(page, second)).toHaveCount(1);

    failure.release();
    await page.reload();
    await expect(surface.entry(page, first)).toHaveCount(1);
    await expect(surface.entry(page, second)).toHaveCount(1);
  });
}

function describeSelection(surface: Surface, tests: readonly ((surface: Surface) => void)[]): void {
  test.describe(`selecting Entries in ${surface.name}`, () => {
    for (const each of tests) each(surface);
  });
}

describeSelection(ENTRY_LOG, [testSelectionWiring, testSelectionRules]);
describeSelection(ENTRY_SEARCH, [testSelectionWiring]);

test('leaves selection mode on Escape while Add entry is being saved with no dialog open', async ({ page }) => {
  const { first, second } = entries3(randomUUID());
  await openWith(page, ENTRY_LOG, [twoLineOf(first, 'Food', 'Cash', '1000')]);
  const form = entryForm(page);
  await fillTwoLineEntry(form, twoLineOf(second, 'Food', 'Cash', '2000'));
  const saving = await holdServerActions(page, ENTRIES_PATH);
  await submit(form, ADD_ENTRY_NAME);
  const adding = form.getByRole('button', { name: ADDING_NAME, exact: true });
  await expect(adding).toBeDisabled();
  const entry = ENTRY_LOG.entry(page, first);
  await entryMemo(entry, first).click();
  await expectSelection(page, [first], []);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.keyboard.press('Escape');

  await expectNotSelecting(page, entry, [first]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(adding).toBeDisabled();
  saving.release();
  await expect(ENTRY_LOG.entry(page, second)).toBeVisible();
});

test.describe('selecting Entries in Entry search with no query', () => {
  test('drops the Entries deleted in a second page from the list after a refused delete, selected or not, and keeps the other selected Entries selected with the refusal announced', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const inRange = (label: string): Heading => ({ ...headingOf(run, label), day: COLD_VISIT_TODAY });
    const refused = inRange('Refused');
    const selected = [inRange('First'), inRange('Second')];
    const unselectedGone = inRange('Unselected gone');
    const kept = inRange('Kept');
    await openWith(
      page,
      ENTRY_SEARCH_COLD_VISIT,
      [refused, unselectedGone, ...selected, kept].map((heading) => twoLineOf(heading, 'Food', 'Cash', '1000')),
    );
    for (const heading of [refused, ...selected]) {
      await entryMemo(ENTRY_SEARCH_COLD_VISIT.entry(page, heading), heading).click();
    }
    await expect(countShown(page, 3)).toBeVisible();
    await expect(ENTRY_SEARCH_COLD_VISIT.entry(page, unselectedGone)).toBeVisible();

    const other = await page.context().newPage();
    await other.goto('/entries');
    for (const heading of [refused, unselectedGone]) {
      await deleteListed(listedHeading(other, heading));
      await expect(listedHeading(other, heading)).toHaveCount(0);
    }
    await other.close();

    await confirmBulkDelete(page, 3);

    await expect(ENTRY_SEARCH_COLD_VISIT.entry(page, refused)).toHaveCount(0);
    await expect(ENTRY_SEARCH_COLD_VISIT.entry(page, unselectedGone)).toHaveCount(0);
    for (const heading of [...selected, kept]) {
      await expect(ENTRY_SEARCH_COLD_VISIT.entry(page, heading)).toHaveCount(1);
    }
    await expectSelection(page, selected, [kept]);
    await expect(announced(page, COLD_VISIT_TODAY).filter({ hasText: refused.title ?? '' })).not.toHaveCount(0);
  });
});

test.describe('selecting Entries in Entry search', () => {
  test('keeps the selection when another Search page loads, and clears it when the Search criteria change', async ({ page }) => {
    test.slow();
    await ENTRY_SEARCH.openBulk(page, BULK_COUNT);
    await clickEmptySpace(ENTRY_SEARCH.shown(page).first());
    await expect(countShown(page, 1)).toBeVisible();

    await ENTRY_SEARCH.loadNext(page, ENTRY_SEARCH.pageSize, BULK_COUNT);
    await expect(countShown(page, 1)).toBeVisible();
    await expect(selectedBoxes(page)).toHaveCount(1);

    await search(page, { memo: 'Bulk 00' });
    await expect(results(page)).toBeVisible();
    await expect(entryMenuButton(ENTRY_SEARCH.shown(page).first())).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
  });

  test('counts every line of a selected Entry when the Search criteria name one Account', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, ENTRY_SEARCH, [
      twoLineOf(first, 'Food', 'Cash', '12500'),
      twoLineOf(second, 'Food', 'Credit card payable', '8000'),
      twoLineOf(third, 'Transportation', 'Cash', '3000'),
    ]);
    await search(page, { account: 'Cash' });
    await expect(resultFor(page, first.memo)).toHaveCount(1);
    await expect(resultFor(page, third.memo)).toHaveCount(1);
    await expect(resultFor(page, second.memo)).toHaveCount(0);

    await entryMemo(resultFor(page, first.memo), first).click();
    await expect(countShown(page, 1)).toBeVisible();
    await expectTotal(page, '12,500');
    await expectNets(page, [
      ['Cash', '-12,500'],
      ['Food', '12,500'],
    ]);
  });
});

test.describe('selecting Entries on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const surface of SURFACES) {
    test(`selects an Entry in ${surface.name} by a tap on its Title, memo or empty space without expanding it, and expands it by its chevron`, { tag: '@webkit' }, async ({ page }) => {
      const run = randomUUID();
      const several: MultiLineEntry = { ...headingOf(run, 'Several'), lines: SEVERAL_LINES };
      await openWith(page, surface, [several]);
      const entry = surface.entry(page, several);

      await entryTitle(entry, { ...several, title: several.title ?? '' }).tap();
      await expect(checkboxOf(page, several)).toBeChecked();
      await entryMemo(entry, several).tap();
      await expect(checkboxOf(page, several)).not.toBeChecked();
      await tapEmptySpace(entry);
      await expect(checkboxOf(page, several)).toBeChecked();
      await expect(chevron(entry, several)).toHaveAttribute('aria-expanded', 'false');

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await chevron(entry, several).tap();
      await expect(chevron(entry, several)).toHaveAttribute('aria-expanded', 'true');
      await page.emulateMedia({ reducedMotion: null });
      await expect(checkboxOf(page, several)).toBeChecked();
      await expect(entryMenuButton(entry)).toHaveCount(0);
      await expect(entry.getByRole('link')).toHaveCount(0);
    });

    test(`scrolls the last Entry of ${surface.name} clear of the Selection sheet with its Accounts open, and expands it by its chevron`, { tag: '@webkit' }, async ({ page }) => {
      await expectLastEntryClearOfOpenSheet(page, surface);
    });

    test(`selects, deselects and deletes Entries in ${surface.name} by touch with the sheet inside the screen`, { tag: '@webkit' }, async ({ page }) => {
      await selectAndDeleteByTouch(page, surface);
    });
  }
});

async function expectLastEntryClearOfOpenSheet(page: Page, surface: Surface): Promise<void> {
  const run = randomUUID();
  const { first, second } = entries3(run);
  const filler = Array.from({ length: 8 }, (_, index) =>
    twoLineOf(headingOf(run, `Filler ${String(index)}`), 'Food', 'Cash', '100'),
  );
  const last: MultiLineEntry = { ...headingOf(run, 'Last'), lines: SEVERAL_LINES };
  await openWith(page, surface, [
    last,
    twoLineOf(first, 'Food', 'Cash', '1000'),
    twoLineOf(second, 'Food', 'Cash', '2000'),
    ...filler,
  ]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(surface.shown(page).last()).toContainText(last.memo);

  await entryMemo(surface.entry(page, first), first).tap();
  await expectSelection(page, [first], [second, last]);
  await accountsDisclosure(page, 2).tap();
  await expect(accountsDisclosure(page, 2)).toHaveAttribute('aria-expanded', 'true');

  const entry = surface.entry(page, last);
  const sheetTop = (await boxOf(sheet(page), 'the Selection sheet')).y;
  expect(bottom(await boxOf(entry, 'the last Entry')), 'the last Entry starts out behind the sheet').toBeGreaterThan(sheetTop);
  await expect
    .poll(
      async () => {
        await scrollToEnd(page);
        const entryBox = await boxOf(entry, 'the last Entry');
        const sheetBox = await boxOf(sheet(page), 'the Selection sheet');
        return bottom(entryBox) - sheetBox.y;
      },
      { message: 'the last Entry ends above the Selection sheet' },
    )
    .toBeLessThanOrEqual(0);

  await chevron(entry, last).tap();
  await expect(chevron(entry, last)).toHaveAttribute('aria-expanded', 'true');
  await page.emulateMedia({ reducedMotion: null });
}

async function selectAndDeleteByTouch(page: Page, surface: Surface): Promise<void> {
  const run = randomUUID();
  const { first, second, third } = entries3(run);
  await openWith(page, surface, [
    twoLineOf(first, 'Food', 'Cash', '1000'),
    twoLineOf(second, 'Food', 'Cash', '2000'),
    twoLineOf(third, 'Food', 'Cash', '3000'),
  ]);

  await entryMemo(surface.entry(page, first), first).tap();
  await expectSelection(page, [first], [second, third]);
  await expectWithinPhone(page, sheet(page));

  await tapEmptySpace(surface.entry(page, second));
  await entryMemo(surface.entry(page, third), third).tap();
  await expectSelection(page, [first, second, third], []);
  await expectTotal(page, '6,000');

  await entryMemo(surface.entry(page, third), third).tap();
  await expectSelection(page, [first, second], [third]);

  await accountsDisclosure(page, 2).tap();
  await expect(accountsDisclosure(page, 2)).toHaveAttribute('aria-expanded', 'true');
  await expectWithinPhone(page, sheet(page));

  await expect(actions(page)).toBeVisible();
  await bulkDelete(page, 2).tap();
  const dialog = bulkDeleteDialog(page, 2);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).tap();

  await expect(dialog).toBeHidden();
  await expect(surface.entry(page, third)).toHaveCount(1);
  await expect(surface.entry(page, first)).toHaveCount(0);
  await expect(surface.entry(page, second)).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  await expect(announced(page, /deleted/i)).not.toHaveCount(0);
}
