import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayInBrowser } from './accounts';
import { shownDay } from './day-input';
import { discardDialog } from './dialog';
import {
  accountChoice,
  accountTick,
  addLine,
  dateField,
  entryForm,
  expectListed,
  fillHeading,
  listedEntry,
  memoOf,
  openEntryForm,
  postEntries,
  submit,
  titleField,
  titled,
  type Line,
} from './entries';
import {
  expectFocusInDescriptionWithNoList,
  expectAsFirstOpened,
  openBooksForReset,
  pressReset,
  resetButton,
  typeSomething,
} from './entry-form-reset';
import {
  closeList,
  expectListedInOrder,
  expectRowAmount,
  expectTwoLineFilled,
  fillFormFrom,
  memoField,
  openList,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { MODES } from './sheet-tab-places';
import { pressUntilFocused } from './language';
import { type EntryFormMode } from './settings';

const ADDED_LINES: readonly Line[] = [
  { side: 'Debit', account: 'Transportation', amount: '700' },
  { side: 'Debit', account: 'Food', amount: '300' },
  { side: 'Credit', account: 'Salary', amount: '400' },
];

async function typeEverything(form: Locator, mode: EntryFormMode, day: string): Promise<void> {
  await fillHeading(form, { day, title: 'Discarded title', memo: 'Discarded memo' });
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Transportation').check();
    await accountChoice(form, 'Credit', 'Salary').check();
    await form.getByLabel('Amount').fill('700');
    return;
  }
  for (const line of ADDED_LINES) await addLine(form, line);
}

async function typeNewLines(form: Locator, mode: EntryFormMode, amount: string): Promise<void> {
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', 'Cash').check();
    await form.getByLabel('Amount').fill(amount);
    return;
  }
  await addLine(form, { side: 'Debit', account: 'Food', amount });
  await addLine(form, { side: 'Credit', account: 'Cash', amount });
}

async function expectModeKept(page: Page, mode: EntryFormMode): Promise<void> {
  await page.reload();
  await expectAsFirstOpened(entryForm(page), mode);
}

for (const mode of MODES) {
  test(`empties typed input, returns Date to today, asks nothing and posts nothing, keeping ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await typeEverything(form, mode, await dayInBrowser(page, -3));

    await pressReset(form);

    await expectAsFirstOpened(form, mode);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('entry')).toHaveCount(0);
    await expectModeKept(page, mode);
  });

  test(`empties what a frequent entry filled in ${mode}, and what was changed after it`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Lunch');
    const form = await openBooksForReset(page, mode);
    await saveTemplates(page, mode, [twoLineTemplate(title, 'Template memo', 'Food', 'Cash', '8000')]);
    await fillFormFrom(page, title);
    await expect(titleField(form)).toHaveValue(title);

    await pressReset(form);
    await expectAsFirstOpened(form, mode);

    await fillFormFrom(page, title);
    await memoField(form).fill('Changed after the fill');
    await pressReset(form);
    await expectAsFirstOpened(form, mode);
  });

  test(`posts only the new input from a reset form in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await typeEverything(form, mode, await dayInBrowser(page, -3));
    await pressReset(form);

    const memo = memoOf('After the reset');
    await memoField(form).fill(memo);
    await typeNewLines(form, mode, '1200');
    await submit(form);

    await expectListed(page, memo, await dayInBrowser(page), [
      { account: 'Food', amount: '1,200' },
      { account: 'Cash', amount: '1,200' },
    ]);
    await expect(listedEntry(page, memo)).not.toContainText('Discarded');
    await expect(page.getByTestId('entry')).toHaveCount(1);
  });

  test(`puts focus in the Description with no list of Titles open after a reset in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await postEntries(page, [titled('Offered title', memoOf('Offers a Title'))]);
    await openEntryForm(page, mode);
    await typeSomething(form);

    await pressReset(form);

    await expectFocusInDescriptionWithNoList(form);
  });
}

const DAYS_AWAY: readonly { readonly name: string; readonly type: (page: Page, form: Locator) => Promise<void> }[] = [
  {
    name: 'another day',
    type: async (page, form) => {
      await dateField(form).fill(await dayInBrowser(page, -3));
    },
  },
  {
    name: 'a half-typed day',
    type: async (_page, form) => {
      await dateField(form).fill('202');
    },
  },
  {
    name: 'the day kept after Add entry',
    type: async (page, form) => {
      const kept = await dayInBrowser(page, -3);
      const memo = memoOf('Kept day');
      await fillHeading(form, { day: kept, memo });
      await typeNewLines(form, 'Two-line mode', '500');
      await submit(form);
      await expect(listedEntry(page, memo)).toHaveCount(1);
      await expect(memoField(form)).toHaveValue('');
      await expect(dateField(form)).toHaveValue(shownDay(kept));
    },
  },
];

for (const away of DAYS_AWAY) {
  test(`returns Date to today from ${away.name}`, async ({ page }) => {
    const form = await openBooksForReset(page, 'Two-line mode');
    await away.type(page, form);

    await pressReset(form);

    await expectAsFirstOpened(form, 'Two-line mode');
  });
}

test('leaves Entries and frequent entries as they were', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Kept');
  const memo = memoOf('Posted before');
  const form = await openBooksForReset(page, 'Two-line mode');
  await postEntries(page, [titled('Posted', memo)]);
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, 'Template memo', 'Food', 'Cash', '8000')]);
  await fillFormFrom(page, title);
  await form.getByLabel('Amount').fill('9999');

  await pressReset(form);
  await expectAsFirstOpened(form, 'Two-line mode');
  await page.reload();

  await expect(listedEntry(page, memo)).toHaveCount(1);
  await expect(page.getByTestId('entry')).toHaveCount(1);
  const list = await openList(page);
  await expectListedInOrder(list, [title]);
  await expectRowAmount(list, title, /8,000/);
  await closeList(page);
  await fillFormFrom(page, title);
  await expect(memoField(form)).toHaveValue('Template memo');
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '8000' });
});

for (const key of ['Enter', 'Space']) {
  test(`is reached with Tab and pressed with ${key}`, async ({ page }) => {
    const form = await openBooksForReset(page, 'Multi-line mode');
    await accountTick(form, 'Debit', 'Food').check();
    await typeSomething(form);
    await expect(resetButton(form)).toBeEnabled();

    await pressUntilFocused(page, 'Shift+Tab', resetButton(form), 10);
    await page.keyboard.press(key);

    await expectAsFirstOpened(form, 'Multi-line mode');
    await expectFocusInDescriptionWithNoList(form);
    await expect(discardDialog(page)).toHaveCount(0);
  });
}
