import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addOldWallet, boxOf, OLD_WALLET, WALLET_ENDED } from './accounts';
import { reportTable, showReport } from './assets-and-liabilities';
import { shownDay } from './day-input';
import { clickScrim, closeDialog, closeDiscarding, discardChanges, discardDialog, keepEditing } from './dialog';
import {
  anyBulkEditDialog,
  bulkEdit,
  bulkEditDialog,
  changedCount,
  changeDay,
  chooseReplacement,
  clearRadio,
  clearText,
  dayBox,
  expectRefusalOmitting,
  expectRefusalSaying,
  inSecondPage,
  leaveButton,
  nothingWillChange,
  offeredReplacement,
  onBothSidesAlready,
  openBulkEdit,
  replaceable,
  replaceAccount,
  rowButton,
  saveButton,
  selectAndEdit,
  setRadio,
  setText,
  textBox,
  replacedAccounts,
  willChange,
  replacementBox,
} from './edit-selected-entries';
import {
  amountShown,
  DAY,
  deleteListed,
  editMemo,
  expectListed,
  listedEntry,
  listedHeading,
  postEntries,
  saveEdit,
  type Heading,
  type TwoLineEntry,
} from './entries';
import { entryMemo } from './entry-density';
import { ENTRY_LOG, ENTRY_SEARCH, SURFACES, type Surface } from './entry-surfaces';
import { showStatement, statementTable } from './income-statement';
import { tabTo } from './language';
import { amountCell } from './report-tables';
import { abortServerActions, ASSETS_AND_LIABILITIES_PATH, INCOME_STATEMENT_PATH } from './routes';
import {
  actions,
  announced,
  bulkDelete,
  checkboxOf,
  countShown,
  entries3,
  entryName,
  expectSelection,
  headingOf,
  openWith,
  reachByKeyboard,
  selectByMemo,
  selectedBoxes,
  sheet,
  toggleFromKeyboard,
  twoLineOf,
} from './select-entries';
import { BOOKS_OPEN } from './session';
import { liveRegions } from './settings';
import { expectWithinPhone, PHONE } from './viewport';

const EARLIER_DAY = '2026-08-20';

const BEFORE_WALLET = '2026-08-10';

const foodForCash = (heading: Heading, amount = '1000'): TwoLineEntry => twoLineOf(heading, 'Food', 'Cash', amount);

const shownAs = (debit: string, credit: string, amount: string): readonly { account: string; amount: string }[] => [
  { account: debit, amount },
  { account: credit, amount },
];

async function expectDone(page: Page, surface: Surface, dialog: Locator, changed: number): Promise<void> {
  await expect(dialog).toBeHidden();
  await expect(announced(page, changedCount(changed))).not.toHaveCount(0);
  await expect(surface.shown(page).first()).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
  await expect(selectedBoxes(page)).toHaveCount(0);
}

type Elsewhere = {
  readonly change: string;
  readonly apply: (other: Page, heading: Heading) => Promise<void>;
  readonly expectLeft: (page: Page, heading: Heading) => Promise<void>;
};

const elsewhereMemo = (heading: Heading): string => `${heading.memo} elsewhere`;

const deleteThere = async (other: Page, heading: Heading): Promise<void> => {
  await deleteListed(listedHeading(other, heading));
  await expect(listedHeading(other, heading)).toHaveCount(0);
};

const ELSEWHERE: readonly Elsewhere[] = [
  {
    change: 'deleted',
    apply: deleteThere,
    expectLeft: async (page, heading) => {
      await expect(listedHeading(page, heading)).toHaveCount(0);
    },
  },
  {
    change: 'edited',
    apply: (other, heading) => editMemo(other, heading.memo, elsewhereMemo(heading)),
    expectLeft: async (page, heading) => {
      await expect(listedEntry(page, elsewhereMemo(heading))).toHaveCount(1);
    },
  },
];

function testOpening(surface: Surface): void {
  test('offers the edit beside Delete for one selected Entry and for several, and opens a dialog with every change left unchanged', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [foodForCash(first), foodForCash(second), foodForCash(third)]);
    await expect(sheet(page)).toHaveCount(0);

    await selectByMemo(page, surface, [first]);
    const one = bulkEdit(page, 1);
    await expect(one).toBeVisible();
    const editBox = await boxOf(one, 'the edit button');
    const deleteBox = await boxOf(bulkDelete(page, 1), 'the delete button');
    expect(editBox.x + editBox.width, 'the edit button stands left of Delete').toBeLessThanOrEqual(deleteBox.x);

    const single = await openBulkEdit(page, 1);
    await closeDialog(single);
    await expect(single).toBeHidden();

    for (const heading of [second, third]) await entryMemo(surface.entry(page, heading), heading).click();
    await expect(countShown(page, 3)).toBeVisible();
    const dialog = await openBulkEdit(page, 3);
    for (const name of ['Change date', 'Change description', 'Change memo', 'Replace an account'] as const) {
      await expect(rowButton(dialog, name)).toBeVisible();
    }
    await expect(nothingWillChange(dialog)).toBeVisible();
    await expect(saveButton(dialog)).toBeDisabled();
  });
}

function testSaving(surface: Surface): void {
  test('gives the selected Entries the chosen day, Title and memo together, keeps the others, and announces how many changed', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [foodForCash(first), foodForCash(second, '2000'), foodForCash(third, '3000')]);
    const title = `Renamed ${run.slice(0, 8)}`;
    const memo = `Noted ${run}`;

    const dialog = await selectAndEdit(page, surface, [first, second]);
    await changeDay(dialog, EARLIER_DAY);
    await setText(dialog, 'description', title);
    await setText(dialog, 'memo', memo);
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await saveButton(dialog).click();
    await expectDone(page, surface, dialog, 2);

    const edited = listedEntry(page, memo);
    await expect(edited).toHaveCount(2);
    for (const index of [0, 1]) {
      await expect(edited.nth(index)).toContainText(EARLIER_DAY);
      await expect(edited.nth(index)).toContainText(title);
    }
    await expectListed(page, third.memo, DAY, shownAs('Food', 'Cash', '3,000'));
    await expect(listedEntry(page, third.memo)).toContainText(third.title ?? '');
    await expect(listedEntry(page, first.memo)).toHaveCount(0);
    await expect(listedEntry(page, second.memo)).toHaveCount(0);

    await page.goto('/entries');
    await expect(listedEntry(page, memo)).toHaveCount(2);
    await ENTRY_SEARCH.open(page);
    await expect(listedEntry(page, memo)).toHaveCount(2);
    await expect(listedEntry(page, third.memo)).toHaveCount(1);
    await expect(listedEntry(page, first.memo)).toHaveCount(0);
  });
}

function testRefusals(surface: Surface): void {
  test('refuses an Account that is not active on the new day, names the Entries by day and Title or memo, and keeps the input and the selection', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const titled = headingOf(run, 'Titled');
    const untitled: Heading = { day: DAY, memo: `Plain memo ${run}` };
    const unaffected = headingOf(run, 'Unaffected');
    await openWith(page, ENTRY_LOG, [foodForCash(unaffected)]);
    await addOldWallet(page);
    await postEntries(page, [
      twoLineOf(titled, 'Food', OLD_WALLET, '1000'),
      twoLineOf(untitled, 'Food', OLD_WALLET, '2000'),
    ]);
    await surface.open(page);

    const dialog = await selectAndEdit(page, surface, [titled, untitled, unaffected]);
    await changeDay(dialog, WALLET_ENDED);
    await saveButton(dialog).click();

    await expectRefusalSaying(dialog, /not active/i, OLD_WALLET.added, entryName(titled), entryName(untitled));
    await expectRefusalOmitting(dialog, entryName(unaffected));
    await expect(dayBox(dialog)).toHaveValue(shownDay(WALLET_ENDED));

    await closeDiscarding(dialog);
    await expectSelection(page, [titled, untitled, unaffected], []);
    await page.goto('/entries');
    for (const heading of [titled, untitled, unaffected]) {
      await expect(listedHeading(page, heading)).toContainText(DAY);
    }
    await expect(listedEntry(page, WALLET_ENDED)).toHaveCount(0);
  });

  for (const { change, apply, expectLeft } of ELSEWHERE) {
    test(`names a selected Entry ${change} in a second page, drops it from the selection, posts nothing, and edits the rest when saved again`, async ({ page }) => {
      test.slow();
      const run = randomUUID();
      const { first, second, third } = entries3(run);
      await openWith(page, surface, [foodForCash(first), foodForCash(second), foodForCash(third)]);
      const memo = `Noted ${run}`;
      const dialog = await selectAndEdit(page, surface, [first, second, third]);
      await setText(dialog, 'memo', memo);
      await inSecondPage(page, (other) => apply(other, first));

      await saveButton(dialog).click();

      const remaining = anyBulkEditDialog(page);
      await expectRefusalSaying(remaining, entryName(first));
      await expectRefusalOmitting(remaining, entryName(second), entryName(third));
      await expect(bulkEditDialog(page, 2)).toBeVisible();
      await expect(textBox(remaining, 'memo')).toHaveValue(memo);
      await expect(willChange(remaining, 2, 2)).toBeVisible();
      await inSecondPage(page, async (other) => {
        await expect(listedEntry(other, second.memo)).toHaveCount(1);
        await expect(listedEntry(other, third.memo)).toHaveCount(1);
        await expect(listedEntry(other, memo)).toHaveCount(0);
      });

      await saveButton(remaining).click();
      await expectDone(page, surface, anyBulkEditDialog(page), 2);
      await expect(listedEntry(page, memo)).toHaveCount(2);
      await expectLeft(page, first);
    });
  }

  test('closes the dialog, ends selection mode and announces the Entries, posting nothing, when every selected Entry is gone', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, surface, [foodForCash(first), foodForCash(second), foodForCash(third)]);
    const memo = `Noted ${run}`;
    const dialog = await selectAndEdit(page, surface, [first, second]);
    await setText(dialog, 'memo', memo);
    await inSecondPage(page, async (other) => {
      await deleteThere(other, first);
      await editMemo(other, second.memo, elsewhereMemo(second));
    });

    await saveButton(dialog).click();

    await expect(anyBulkEditDialog(page)).toHaveCount(0);
    for (const heading of [first, second]) {
      await expect(announced(page, entryName(heading))).not.toHaveCount(0);
    }
    await expect(surface.entry(page, third)).toHaveCount(1);
    await expect(sheet(page)).toHaveCount(0);
    await expect(selectedBoxes(page)).toHaveCount(0);
    await inSecondPage(page, async (other) => {
      await expect(listedEntry(other, third.memo)).toHaveCount(1);
      await expect(listedEntry(other, elsewhereMemo(second))).toHaveCount(1);
      await expect(listedEntry(other, memo)).toHaveCount(0);
    });
  });

  test('posts nothing, keeps the input and the selection and says the edit failed when saving fails for another reason', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [foodForCash(first), foodForCash(second)]);
    const memo = `Noted ${run}`;
    const dialog = await selectAndEdit(page, surface, [first, second]);
    await setText(dialog, 'memo', memo);
    const failure = await abortServerActions(page, surface.path);

    await saveButton(dialog).click();

    await expectRefusalSaying(dialog, /couldn[\u2019']t save your changes/i);
    await expect(textBox(dialog, 'memo')).toHaveValue(memo);
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await inSecondPage(page, async (other) => {
      await expect(listedEntry(other, first.memo)).toHaveCount(1);
      await expect(listedEntry(other, second.memo)).toHaveCount(1);
      await expect(listedEntry(other, memo)).toHaveCount(0);
    });

    await closeDiscarding(dialog);
    await expectSelection(page, [first, second], []);

    failure.release();
    const again = await openBulkEdit(page, 2);
    await setText(again, 'memo', memo);
    await saveEdit(again);
    await expect(listedEntry(page, memo)).toHaveCount(2);
  });

  test('asks Discard unsaved changes? when the dialog is closed with changes, closes at once without them, and keeps the selection either way', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, surface, [foodForCash(first), foodForCash(second)]);
    const draft = `Draft ${run}`;

    const untouched = await selectAndEdit(page, surface, [first, second]);
    await closeDialog(untouched);
    await expect(untouched).toBeHidden();
    await expect(discardDialog(page)).toHaveCount(0);
    await expectSelection(page, [first, second], []);

    const cancelled = await openBulkEdit(page, 2);
    await cancelled.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(cancelled).toBeHidden();
    await expect(discardDialog(page)).toHaveCount(0);

    const dialog = await openBulkEdit(page, 2);
    await setText(dialog, 'memo', draft);
    const field = textBox(dialog, 'memo');
    await closeDialog(dialog);
    await keepEditing(dialog, field, draft);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await keepEditing(dialog, field, draft);
    await clickScrim(page);
    await keepEditing(dialog, field, draft);
    await field.press('Escape');
    await discardChanges(dialog);
    await expectSelection(page, [first, second], []);
    await expect(listedEntry(page, draft)).toHaveCount(0);

    const reopened = await openBulkEdit(page, 2);
    await expect(rowButton(reopened, 'Change memo')).toBeVisible();
    await expect(nothingWillChange(reopened)).toBeVisible();
  });
}

function describeEditing(surface: Surface): void {
  test.describe(`editing the selected Entries in ${surface.name}`, () => {
    testOpening(surface);
    testSaving(surface);
    testRefusals(surface);
  });
}

for (const surface of SURFACES) describeEditing(surface);

test.describe('the changes of an edit of the selected Entries', () => {
  test('changes the calendar day alone, the Title alone and the memo alone, keeping what else each Entry has', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second, '2000')]);

    const byDay = await selectAndEdit(page, ENTRY_LOG, [first, second]);
    await changeDay(byDay, EARLIER_DAY);
    await saveEdit(byDay);
    for (const heading of [first, second]) {
      await expect(listedHeading(page, heading)).toContainText(EARLIER_DAY);
      await expect(listedHeading(page, heading)).toContainText(heading.title ?? '');
    }

    const moved = (heading: Heading): Heading => ({ ...heading, day: EARLIER_DAY });
    const title = `Renamed ${run.slice(0, 8)}`;
    const byTitle = await selectAndEdit(page, ENTRY_LOG, [moved(first), moved(second)]);
    await setText(byTitle, 'description', title);
    await saveEdit(byTitle);
    for (const heading of [first, second]) {
      await expect(listedHeading(page, heading)).toContainText(title);
      await expect(listedHeading(page, heading)).toContainText(EARLIER_DAY);
    }

    const retitled = (heading: Heading): Heading => ({ ...moved(heading), title });
    const memo = `Noted ${run}`;
    const byMemo = await selectAndEdit(page, ENTRY_LOG, [retitled(first), retitled(second)]);
    await setText(byMemo, 'memo', memo);
    await saveEdit(byMemo);
    await expect(listedEntry(page, memo)).toHaveCount(2);
    for (const index of [0, 1]) {
      await expect(listedEntry(page, memo).nth(index)).toContainText(title);
      await expect(listedEntry(page, memo).nth(index)).toContainText(EARLIER_DAY);
    }
  });

  test('keeps each Entry\'s own value for a change chosen but left without a value, and clears no text by an empty field', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second, '2000')]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second]);
    await rowButton(dialog, 'Change date').click();
    await rowButton(dialog, 'Change description').click();
    await rowButton(dialog, 'Change memo').click();
    await rowButton(dialog, 'Replace an account').click();
    await replaceable(dialog, 'Food', 2).check();
    await expect(nothingWillChange(dialog)).toBeVisible();
    await expect(saveButton(dialog)).toBeDisabled();

    await setRadio(dialog, 'description').check();
    await textBox(dialog, 'description').fill('Typed');
    await textBox(dialog, 'description').fill('');
    await setRadio(dialog, 'memo').check();
    await textBox(dialog, 'memo').fill('');
    await expect(nothingWillChange(dialog)).toBeVisible();
    await expect(saveButton(dialog)).toBeDisabled();

    await dayBox(dialog).fill(EARLIER_DAY);
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await saveEdit(dialog);

    for (const [heading, amount] of [[first, '1,000'], [second, '2,000']] as const) {
      await expectListed(page, heading.memo, EARLIER_DAY, shownAs('Food', 'Cash', amount));
      await expect(listedEntry(page, heading.memo)).toContainText(heading.title ?? '');
    }
  });

  test('clears the Title of the selected Entries by the explicit choice, keeping their memos', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second)]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second]);
    await clearText(dialog, 'description');
    await expect(clearRadio(dialog, 'description')).toBeChecked();
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await saveEdit(dialog);

    await page.reload();
    for (const heading of [first, second]) {
      await expect(listedEntry(page, heading.memo)).toHaveCount(1);
      await expect(listedEntry(page, heading.memo)).not.toContainText(heading.title ?? '');
    }
  });

  test('clears the memo of the selected Entries by the explicit choice, keeping their Titles', async ({ page }) => {
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second)]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second]);
    await clearText(dialog, 'memo');
    await expect(clearRadio(dialog, 'memo')).toBeChecked();
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await saveEdit(dialog);

    await page.reload();
    for (const heading of [first, second]) {
      await expect(listedEntry(page, heading.title ?? '')).toHaveCount(1);
      await expect(listedEntry(page, heading.title ?? '')).not.toContainText(heading.memo);
    }
  });

  test('offers the Accounts the selected Entries name and replaces one on both Sides, keeping Sides and amounts, while an Entry that does not name it gets the other changes', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    const unselected = headingOf(run, 'Unselected');
    await openWith(page, ENTRY_LOG, [
      foodForCash(first),
      twoLineOf(second, 'Cash', 'Food', '400'),
      twoLineOf(third, 'Transportation', 'Cash', '900'),
      twoLineOf(unselected, 'Other living expenses', 'Bank deposits', '100'),
    ]);
    const memo = `Noted ${run}`;

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second, third]);
    await rowButton(dialog, 'Replace an account').click();
    await expect(replacedAccounts(dialog).getByRole('radio')).toHaveCount(3);
    await expect(replaceable(dialog, 'Cash', 3)).toBeVisible();
    await expect(replaceable(dialog, 'Food', 2)).toBeVisible();
    await expect(replaceable(dialog, 'Transportation', 1)).toBeVisible();
    await replaceable(dialog, 'Food', 2).check();
    await chooseReplacement(dialog, 'Other living expenses');
    await expect(willChange(dialog, 2, 3)).toBeVisible();
    await setText(dialog, 'memo', memo);
    await expect(willChange(dialog, 3, 3)).toBeVisible();
    await saveEdit(dialog);

    const edited = listedEntry(page, memo);
    await expect(edited).toHaveCount(3);
    for (const [heading, debit, credit, amount] of [
      [first, 'Other living expenses', 'Cash', '1,000'],
      [second, 'Cash', 'Other living expenses', '400'],
      [third, 'Transportation', 'Cash', '900'],
    ] as const) {
      const entry = edited.filter({ hasText: heading.title ?? '' });
      const lines = entry.getByTestId('entry-line');
      await expect(lines).toHaveCount(2);
      await expect(lines.nth(0)).toContainText(debit);
      await expect(lines.nth(1)).toContainText(credit);
      await expect(entry.getByTestId('entry-total')).toContainText(amountShown(amount));
    }
    await expectListed(page, unselected.memo, DAY, shownAs('Other living expenses', 'Bank deposits', '100'));
  });

  test('counts the Entries that will change as the input changes, and cannot be saved while there are none', async ({ page }) => {
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    const elsewhere: Heading = { ...third, day: EARLIER_DAY };
    await openWith(page, ENTRY_LOG, [
      foodForCash(first),
      foodForCash(second),
      twoLineOf(elsewhere, 'Transportation', 'Cash', '900'),
    ]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second, elsewhere]);
    await expect(nothingWillChange(dialog)).toBeVisible();
    await changeDay(dialog, EARLIER_DAY);
    await expect(willChange(dialog, 2, 3)).toBeVisible();
    await expect(liveRegions(dialog).filter({ hasText: '2 of 3 entries will change' })).not.toHaveCount(0);
    await dayBox(dialog).fill(DAY);
    await expect(willChange(dialog, 1, 3)).toBeVisible();
    await leaveButton(dialog, 'date').click();
    await expect(nothingWillChange(dialog)).toBeVisible();
    await expect(saveButton(dialog)).toBeDisabled();

    await rowButton(dialog, 'Replace an account').click();
    await replaceable(dialog, 'Food', 2).check();
    await chooseReplacement(dialog, 'Other living expenses');
    await expect(willChange(dialog, 2, 3)).toBeVisible();
    await expect(saveButton(dialog)).toBeEnabled();
    await leaveButton(dialog, 'accounts').click();
    await expect(nothingWillChange(dialog)).toBeVisible();

    await setText(dialog, 'memo', second.memo);
    await expect(willChange(dialog, 2, 3)).toBeVisible();
    await leaveButton(dialog, 'memo').click();
    await setText(dialog, 'description', first.title ?? '');
    await expect(willChange(dialog, 2, 3)).toBeVisible();
    await leaveButton(dialog, 'description').click();
    await expect(nothingWillChange(dialog)).toBeVisible();
    await expect(saveButton(dialog)).toBeDisabled();
  });

  test('keeps each corrected Entry in its place in the Entry log, with its day, Title and memo changed', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second), foodForCash(third)]);
    await ENTRY_LOG.expectShown(page, [third.memo, second.memo, first.memo]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second]);
    await changeDay(dialog, EARLIER_DAY);
    await setText(dialog, 'description', `Renamed ${run.slice(0, 8)}`);
    await saveEdit(dialog);

    await expect(listedHeading(page, second)).toContainText(EARLIER_DAY);
    await ENTRY_LOG.expectShown(page, [third.memo, second.memo, first.memo]);
    await page.reload();
    await ENTRY_LOG.expectShown(page, [third.memo, second.memo, first.memo]);
  });

  test('shows the new day and Account in the reports after saving', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second, third } = entries3(run);
    await openWith(page, ENTRY_LOG, [
      foodForCash(first),
      foodForCash(second, '2000'),
      twoLineOf(third, 'Cash', 'Food', '500'),
    ]);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [first, second, third]);
    await changeDay(dialog, EARLIER_DAY);
    await replaceAccount(dialog, 'Cash', 3, 'Credit card payable');
    await saveEdit(dialog);

    await page.goto(INCOME_STATEMENT_PATH);
    await showStatement(page, BOOKS_OPEN, '2026-08-31');
    await expect(amountCell(statementTable(page, 'Totals'), 'Total expenses')).toHaveText('2,500');
    await page.goto(ASSETS_AND_LIABILITIES_PATH);
    await showReport(page, '2026-08-31');
    await expect(amountCell(reportTable(page, 'Totals'), 'Total liabilities')).toHaveText('2,500');
  });

  test('refuses an Account that is not active on an Entry\'s own day, and saves once another Account is chosen', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const inUse = headingOf(run, 'In use');
    const before: Heading = { ...headingOf(run, 'Before'), day: BEFORE_WALLET };
    await openWith(page, ENTRY_LOG, [foodForCash(inUse), foodForCash(before)]);
    await addOldWallet(page);
    await ENTRY_LOG.open(page);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [inUse, before]);
    await replaceAccount(dialog, 'Cash', 2, OLD_WALLET.added);
    await saveButton(dialog).click();

    await expectRefusalSaying(dialog, /not active/i, entryName(before));
    await expectRefusalOmitting(dialog, entryName(inUse));
    await expect(replaceable(dialog, 'Cash', 2)).toBeChecked();
    await expect(replacementBox(dialog)).toHaveValue(OLD_WALLET.added);
    await expect(willChange(dialog, 2, 2)).toBeVisible();
    await inSecondPage(page, async (other) => {
      for (const heading of [inUse, before]) await expect(listedHeading(other, heading)).toContainText('Cash');
      await expect(listedEntry(other, OLD_WALLET.added)).toHaveCount(0);
    });

    await chooseReplacement(dialog, 'Bank deposits');
    await saveEdit(dialog);
    for (const heading of [inUse, before]) {
      await expect(listedHeading(page, heading)).toContainText('Bank deposits');
    }
  });

  test('refuses a replacement that newly puts one Account on both Sides of an Entry, and not an Entry that already had it on both', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const transfer = headingOf(run, 'Transfer');
    const spending = headingOf(run, 'Spending');
    const already = headingOf(run, 'Already');
    await openWith(page, ENTRY_LOG, [
      twoLineOf(transfer, 'Bank deposits', 'Cash', '5000'),
      foodForCash(spending),
    ]);
    await postEntries(page, [onBothSidesAlready(already)]);
    await ENTRY_LOG.open(page);

    const dialog = await selectAndEdit(page, ENTRY_LOG, [transfer, spending, already]);
    await replaceAccount(dialog, 'Food', 2, 'Cash');
    const memo = `Noted ${run}`;
    await setText(dialog, 'memo', memo);
    await saveButton(dialog).click();

    await expectRefusalSaying(dialog, /both sides/i, entryName(spending));
    await expectRefusalOmitting(dialog, entryName(transfer), entryName(already));
    await expect(textBox(dialog, 'memo')).toHaveValue(memo);
    await expect(replacementBox(dialog)).toHaveValue('Cash');

    await leaveButton(dialog, 'accounts').click();
    await rowButton(dialog, 'Replace an account').click();
    await replaceable(dialog, 'Bank deposits', 1).check();
    await chooseReplacement(dialog, 'Cash');
    await saveButton(dialog).click();
    await expectRefusalSaying(dialog, /both sides/i, entryName(transfer));
    await expectRefusalOmitting(dialog, entryName(spending));
    await closeDiscarding(dialog);
    await expectSelection(page, [transfer, spending, already], []);
    await page.goto('/entries');
    await expect(listedHeading(page, transfer)).toHaveCount(1);
    await expect(listedEntry(page, memo)).toHaveCount(0);
  });

  test('reports a deleted Entry and an invalid one in one attempt, drops only the deleted one from the selection, and posts nothing', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const transfer = headingOf(run, 'Transfer');
    const gone = headingOf(run, 'Gone');
    const fine = headingOf(run, 'Fine');
    await openWith(page, ENTRY_LOG, [
      twoLineOf(transfer, 'Bank deposits', 'Cash', '5000'),
      foodForCash(gone),
      twoLineOf(fine, 'Bank deposits', 'Food', '300'),
    ]);
    const dialog = await selectAndEdit(page, ENTRY_LOG, [transfer, gone, fine]);
    await replaceAccount(dialog, 'Bank deposits', 2, 'Cash');
    await inSecondPage(page, (other) => deleteThere(other, gone));

    await saveButton(dialog).click();

    const remaining = anyBulkEditDialog(page);
    await expectRefusalSaying(remaining, entryName(gone), entryName(transfer), /both sides/i);
    await expectRefusalOmitting(remaining, entryName(fine));
    await expect(bulkEditDialog(page, 2)).toBeVisible();
    await expect(replacementBox(remaining)).toHaveValue('Cash');

    await closeDiscarding(remaining);
    await expectSelection(page, [transfer, fine], []);
    await page.goto('/entries');
    await expect(listedHeading(page, fine)).toContainText('Bank deposits');
    await expect(listedHeading(page, transfer)).toContainText('Bank deposits');
  });

  test('is opened, filled, replaced in and saved from the keyboard', async ({ page }) => {
    test.slow();
    const run = randomUUID();
    const { first, second } = entries3(run);
    await openWith(page, ENTRY_LOG, [foodForCash(first), foodForCash(second)]);
    const memo = `Noted ${run}`;
    await toggleFromKeyboard(page, first);
    await reachByKeyboard(page, checkboxOf(page, second));
    await page.keyboard.press('Space');
    await expect(countShown(page, 2)).toBeVisible();

    await reachByKeyboard(page, bulkEdit(page, 2));
    await page.keyboard.press('Enter');
    const dialog = bulkEditDialog(page, 2);
    await expect(dialog).toBeVisible();

    await tabTo(page, rowButton(dialog, 'Change memo'));
    await page.keyboard.press('Enter');
    await tabTo(page, setRadio(dialog, 'memo'));
    await page.keyboard.press('Space');
    await tabTo(page, textBox(dialog, 'memo'));
    await page.keyboard.type(memo);

    await tabTo(page, rowButton(dialog, 'Replace an account'));
    await page.keyboard.press('Enter');
    await tabTo(page, replacedAccounts(dialog).getByRole('radio').first());
    await page.keyboard.press('Space');
    const food = replaceable(dialog, 'Food', 2);
    for (let press = 0; press < 2 && !(await food.isChecked()); press += 1) await page.keyboard.press('ArrowRight');
    await expect(food).toBeChecked();
    await tabTo(page, replacementBox(dialog));
    await page.keyboard.type('Transportation');
    await expect(offeredReplacement(dialog, 'Transportation')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(replacementBox(dialog)).toHaveValue('Transportation');
    await expect(willChange(dialog, 2, 2)).toBeVisible();

    await tabTo(page, saveButton(dialog));
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(announced(page, changedCount(2))).not.toHaveCount(0);
    await expect(listedEntry(page, memo)).toHaveCount(2);
    await expect(listedEntry(page, memo).first()).toContainText('Transportation');
  });
});

test.describe('editing the selected Entries on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const surface of SURFACES) {
    test(`edits the selected Entries in ${surface.name} by touch with the dialog inside the screen`, { tag: '@webkit' }, async ({ page }) => {
      test.slow();
      const run = randomUUID();
      const { first, second } = entries3(run);
      await openWith(page, surface, [foodForCash(first), foodForCash(second)]);
      const memo = `Noted ${run}`;
      for (const heading of [first, second]) await entryMemo(surface.entry(page, heading), heading).tap();
      await expect(countShown(page, 2)).toBeVisible();

      await expect(actions(page)).toBeVisible();
      await bulkEdit(page, 2).tap();
      const dialog = bulkEditDialog(page, 2);
      await expect(dialog).toBeVisible();
      await expectWithinPhone(page, dialog);
      await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);

      await rowButton(dialog, 'Change date').tap();
      await dayBox(dialog).fill(EARLIER_DAY);
      await rowButton(dialog, 'Change memo').tap();
      await setRadio(dialog, 'memo').check();
      await textBox(dialog, 'memo').fill(memo);
      await rowButton(dialog, 'Replace an account').tap();
      await replaceable(dialog, 'Food', 2).tap();
      await expect(replaceable(dialog, 'Food', 2)).toBeChecked();
      await replacementBox(dialog).tap();
      await replacementBox(dialog).fill('Transportation');
      await offeredReplacement(dialog, 'Transportation').tap();
      await expect(replacementBox(dialog)).toHaveValue('Transportation');
      await expectWithinPhone(page, dialog);
      await expect(willChange(dialog, 2, 2)).toBeVisible();
      await saveButton(dialog).tap();

      await expectDone(page, surface, dialog, 2);
      const edited = listedEntry(page, memo);
      await expect(edited).toHaveCount(2);
      await expect(edited.first()).toContainText(EARLIER_DAY);
      await expect(edited.first()).toContainText('Transportation');
    });
  }
});
