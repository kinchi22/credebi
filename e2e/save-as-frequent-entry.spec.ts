import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  accountChoice,
  DAY,
  entryForm,
  listedEntry,
  openEntryForm,
  pressEntryMenuItem,
  postEntries,
  titleField,
  titled,
  twoLine,
  type Line,
  type MultiLineEntry,
} from './entries';
import { ENTRY_LOG, ENTRY_SEARCH, type Surface } from './entry-surfaces';
import {
  expectLinesFilled,
  expectRefusedTemplate,
  fillFormFrom,
  openList,
  pressSaveTemplate,
  saveAsDialog,
  SAVE_AS_FREQUENT_ENTRY,
  savedAnnouncement,
  saveTemplates,
  titlesShown,
  twoLineTemplate,
  uniqueTitle,
  expectTwoLineFilled,
} from './entry-templates';
import { openWith } from './select-entries';
import { signIn } from './session';
import { setEntryFormMode } from './settings';

const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];

for (const surface of SURFACES) {
  test.describe(surface.name, () => {
    test('opens Save as frequent entry filled from the Entry, saves it with the Title changed, closes, announces it, and lists it in Frequent entries', async ({ page }) => {
      test.slow();
      const title = uniqueTitle('Lunch');
      const memo = `Lunch memo ${randomUUID()}`;
      const posted = titled(title, memo);
      await openWith(page, surface, [{ ...posted, title }]);
      const entry = surface.entry(page, { day: DAY, title, memo });

      await pressEntryMenuItem(entry, SAVE_AS_FREQUENT_ENTRY);

      const dialog = saveAsDialog(page);
      await expect(dialog).toBeVisible();
      await expect(titleField(dialog)).toHaveValue(title);
      await expect(dialog.getByLabel('Memo', { exact: true })).toHaveValue(memo);
      await expect(accountChoice(dialog, 'Debit', 'Food')).toBeChecked();
      await expect(accountChoice(dialog, 'Credit', 'Cash')).toBeChecked();
      await expect(dialog.getByLabel('Amount')).toHaveValue('12500');
      await expect(dialog.getByLabel('Date')).toHaveCount(0);

      const renamed = uniqueTitle('Weekday lunch');
      await titleField(dialog).fill(renamed);
      await pressSaveTemplate(dialog);

      await expect(dialog).toBeHidden();
      await expect(savedAnnouncement(page)).toHaveCount(1);
      await page.goto('/entries');
      const list = await openList(page);
      await expect(titlesShown(list)).toHaveText([renamed]);
    });

    test('asks for a Title when the Entry has none, and saves once one is typed', async ({ page }) => {
      test.slow();
      const memo = `No title ${randomUUID()}`;
      await openWith(page, surface, [twoLine({ day: DAY, memo })]);
      const entry = surface.entry(page, { day: DAY, memo });

      await pressEntryMenuItem(entry, SAVE_AS_FREQUENT_ENTRY);
      const dialog = saveAsDialog(page);
      await expect(dialog).toBeVisible();
      await expect(titleField(dialog)).toHaveValue('');
      await pressSaveTemplate(dialog);
      await expectRefusedTemplate(dialog);

      const title = uniqueTitle('Named');
      await titleField(dialog).fill(title);
      await pressSaveTemplate(dialog);

      await expect(dialog).toBeHidden();
      await expect(savedAnnouncement(page)).toHaveCount(1);
      await page.goto('/entries');
      await expect(titlesShown(await openList(page))).toHaveText([title]);
    });
  });
}

test('refuses to save an Entry as a frequent entry under a Title already taken, ignoring case, and keeps the dialog open', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Lunch');
  const memo = `Lunch memo ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
  await postEntries(page, [{ ...titled(title, memo), title: title.toUpperCase() }]);
  await page.goto('/entries');
  const entry = listedEntry(page, memo);
  await expect(entry).toBeVisible();

  await pressEntryMenuItem(entry, SAVE_AS_FREQUENT_ENTRY);
  const dialog = saveAsDialog(page);
  await pressSaveTemplate(dialog);

  await expectRefusedTemplate(dialog);
  await expect(savedAnnouncement(page)).toHaveCount(0);
});

test('fills the Multi-line mode dialog with every line of the Entry, and saves a template that fills the form again', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const memo = `Pay memo ${randomUUID()}`;
  const lines: readonly Line[] = [
    { side: 'Debit', account: 'Cash', amount: '9000' },
    { side: 'Debit', account: 'Food', amount: '3500' },
    { side: 'Credit', account: 'Salary', amount: '12500' },
  ];
  const entry: MultiLineEntry = { day: DAY, title, memo, lines };
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [entry]);
  await setEntryFormMode(page, 'Multi-line mode');
  await page.goto('/entries');
  await expect(listedEntry(page, memo)).toBeVisible();

  await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
  const dialog = saveAsDialog(page);
  await expect(dialog).toBeVisible();
  await expectLinesFilled(dialog, lines);
  await pressSaveTemplate(dialog);
  await expect(dialog).toBeHidden();

  await fillFormFrom(page, title);
  await expectLinesFilled(entryForm(page), lines);
});

test('opens Save as frequent entry in Multi-line mode for an Entry with several lines on a Side while the form mode is Two-line', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const memo = `Pay memo ${randomUUID()}`;
  const lines: readonly Line[] = [
    { side: 'Debit', account: 'Cash', amount: '9000' },
    { side: 'Debit', account: 'Food', amount: '3500' },
    { side: 'Credit', account: 'Salary', amount: '12500' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [{ day: DAY, title, memo, lines }]);
  await setEntryFormMode(page, 'Two-line mode');
  await page.goto('/entries');
  await expect(listedEntry(page, memo)).toBeVisible();

  await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);

  await expectLinesFilled(saveAsDialog(page), lines);
});

async function openTwoLineFormWith(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
}

test('saves an Entry as a template whose Two-line mode fill matches the Entry', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Lunch');
  const memo = `Lunch memo ${randomUUID()}`;
  await openTwoLineFormWith(page);
  await postEntries(page, [{ ...titled(title, memo), title }]);
  await page.goto('/entries');
  await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
  await pressSaveTemplate(saveAsDialog(page));
  await expect(saveAsDialog(page)).toBeHidden();

  await fillFormFrom(page, title);

  const form = entryForm(page);
  await expect(form.getByLabel('Memo', { exact: true })).toHaveValue(memo);
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '12500' });
});
