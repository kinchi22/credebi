import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { accountType, addAccount, BOOKS_OPEN, remove, showSettings } from './accounts';
import {
  added,
  amountShown,
  DAY,
  entryForm,
  entryMenuItem,
  listedEntry,
  openEntryForm,
  openEntryMenu,
  postEntries,
  pressEntryMenuItem,
  submit,
  titled,
} from './entries';
import {
  deleteTemplateDialog,
  editTemplateDialog,
  fillFormFrom,
  fillTemplate,
  reopenList,
  pressRowMenu,
  templateRow,
  SAVE_AS_FREQUENT_ENTRY,
  saveAsDialog,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
  memoField,
} from './entry-templates';
import { signIn } from './session';

async function expectEntryAsPosted(page: Page, memo: string): Promise<void> {
  await page.goto('/entries');
  const entry = listedEntry(page, memo);
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText(DAY);
  await expect(entry).toContainText(amountShown('12,500'));
  await expect(entry.getByTestId('entry-line')).toHaveCount(2);
}

test('changes no Entry when a template is edited or deleted, whether the Entry was posted from it or saved as it', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Lunch');
  const memo = `Lunch memo ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [{ ...titled(title, memo), title }]);
  await page.goto('/entries');
  await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
  await submit(saveAsDialog(page), 'Save');
  await expect(saveAsDialog(page)).toBeHidden();
  const fromTemplate = `From template ${randomUUID()}`;
  await fillFormFrom(page, title);
  await memoField(entryForm(page)).fill(fromTemplate);
  await submit(entryForm(page));
  await expect(listedEntry(page, fromTemplate)).toHaveCount(1);

  const list = await reopenList(page);
  await pressRowMenu(list, title, 'Edit');
  const dialog = editTemplateDialog(page);
  const changed = uniqueTitle('Changed');
  await fillTemplate(dialog, twoLineTemplate(changed, 'changed memo', 'Transportation', 'Bank deposits', '99'), 'Two-line mode');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();
  await expectEntryAsPosted(page, memo);
  await expect(listedEntry(page, fromTemplate)).toHaveCount(1);

  await page.goto('/entries');
  const after = await reopenList(page);
  await pressRowMenu(after, changed, 'Delete');
  await deleteTemplateDialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(deleteTemplateDialog(page)).toBeHidden();
  await expectEntryAsPosted(page, memo);
  await expect(listedEntry(page, fromTemplate)).toHaveCount(1);
});

test('removes an Account that only a template names, with the template left in the list', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Spare');
  const spare = added('Spare wallet');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: spare.added, activeFrom: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', spare, 'Cash', '700')]);

  await showSettings(page);
  await expect(accountType(page, 'Assets').getByText(spare.added, { exact: true })).toBeVisible();
  await remove(page, 'Assets', spare.added);

  await expect(accountType(page, 'Assets').getByText(spare.added, { exact: true })).toHaveCount(0);
  await page.goto('/entries');
  const list = await reopenList(page);
  await expect(list.getByText(title, { exact: true })).toBeVisible();
  await openEntryMenu(templateRow(list, title));
  await expect(entryMenuItem(page, 'Delete')).toBeVisible();
});
