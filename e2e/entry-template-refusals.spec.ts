import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { closeDialog, discardChanges } from './dialog';
import {
  accountChoice,
  addLine,
  openEntryForm,
  titleField,
  type Line,
  submit,
} from './entries';
import {
  addDialog,
  addTemplateButton,
  editTemplateDialog,
  expectRefusedTemplate,
  fillTemplate,
  openManaging,
  rowEdit,
  saveTemplates,
  TEMPLATE_LIMIT,
  titlesShown,
  twoLineTemplate,
  uniqueTitle,
  type Template,
  memoField,
} from './entry-templates';
import { signIn } from './session';

async function startWith(page: Page, existing: Template): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [existing]);
}

async function openAdd(page: Page): Promise<Locator> {
  const list = await openManaging(page);
  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

async function closeDiscardingAndCount(page: Page, dialog: Locator, count: number): Promise<void> {
  await closeDialog(dialog);
  await discardChanges(dialog);
  await expect(titlesShown(await openManaging(page))).toHaveCount(count);
}

test('refuses a template with no Title and keeps the dialog and its input', async ({ page }) => {
  test.slow();
  await startWith(page, twoLineTemplate(uniqueTitle('Lunch'), '', 'Food', 'Cash', '1000'));
  const dialog = await openAdd(page);
  const memo = `memo ${randomUUID()}`;
  await fillTemplate(dialog, twoLineTemplate('', memo, 'Food', 'Cash', '500'), 'Two-line mode');

  await submit(dialog, 'Save');

  await expectRefusedTemplate(dialog);
  await expect(memoField(dialog)).toHaveValue(memo);
  await closeDiscardingAndCount(page, dialog, 1);
});

test('refuses a second template whose Title is taken, ignoring case and surrounding spaces, and does the same when editing one to a taken Title', async ({ page }) => {
  test.slow();
  const taken = uniqueTitle('Lunch');
  const other = uniqueTitle('Dinner');
  await startWith(page, twoLineTemplate(taken, '', 'Food', 'Cash', '1000'));
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(other, '', 'Food', 'Cash', '2000')]);

  const dialog = await openAdd(page);
  await fillTemplate(dialog, twoLineTemplate(`  ${taken.toUpperCase()} `, '', 'Food', 'Cash', '500'), 'Two-line mode');
  await submit(dialog, 'Save');
  await expectRefusedTemplate(dialog);
  await closeDiscardingAndCount(page, dialog, 2);

  await rowEdit(await openManaging(page), other).click();
  const edit = editTemplateDialog(page);
  await titleField(edit).fill(taken.toLowerCase());
  await submit(edit, 'Save');
  await expectRefusedTemplate(edit);
  await closeDiscardingAndCount(page, edit, 2);
});

for (const missing of ['Credit', 'Debit'] as const) {
  test(`refuses a Two-line mode template with no ${missing.toLowerCase()} Account`, async ({ page }) => {
    test.slow();
    await startWith(page, twoLineTemplate(uniqueTitle('Lunch'), '', 'Food', 'Cash', '1000'));
    const dialog = await openAdd(page);
    await titleField(dialog).fill(uniqueTitle('Half'));
    const chosen = missing === 'Credit' ? 'Debit' : 'Credit';
    await accountChoice(dialog, chosen, chosen === 'Debit' ? 'Food' : 'Cash').check();

    await submit(dialog, 'Save');

    await expectRefusedTemplate(dialog);
    await closeDiscardingAndCount(page, dialog, 1);
  });
}

test('refuses a Multi-line mode template with debit lines only', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [
    { title: uniqueTitle('Lunch'), memo: '', lines: [{ side: 'Debit', account: 'Food', amount: '10' }, { side: 'Credit', account: 'Cash', amount: '10' }] },
  ]);
  const dialog = await openAdd(page);
  await titleField(dialog).fill(uniqueTitle('Debits'));
  await addLine(dialog, { side: 'Debit', account: 'Food', amount: '10' });
  await addLine(dialog, { side: 'Debit', account: 'Cash', amount: '20' });

  await submit(dialog, 'Save');

  await expectRefusedTemplate(dialog);
  await closeDiscardingAndCount(page, dialog, 1);
});

test('refuses a template whose amounts are all given and differ, and keeps one with an amount left blank', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  const unbalanced: readonly Line[] = [
    { side: 'Debit', account: 'Food', amount: '1000' },
    { side: 'Credit', account: 'Cash', amount: '2000' },
  ];
  const blank: readonly Line[] = [
    { side: 'Debit', account: 'Food', amount: '1000' },
    { side: 'Credit', account: 'Cash', amount: '' },
  ];
  const first = await openAdd(page);
  await fillTemplate(first, { title: uniqueTitle('Off'), memo: '', lines: unbalanced }, 'Multi-line mode');

  await submit(first, 'Save');

  await expectRefusedTemplate(first);
  await closeDiscardingAndCount(page, first, 0);

  const kept = uniqueTitle('Open');
  const second = await openAdd(page);
  await fillTemplate(second, { title: kept, memo: '', lines: blank }, 'Multi-line mode');
  await submit(second, 'Save');
  await expect(second).toBeHidden();
  await expect((await openManaging(page)).getByText(kept, { exact: true })).toBeVisible();
});

test('refuses a 51st template with a reason that names the limit, and keeps the 50 it has', async ({ page }) => {
  test.setTimeout(300_000);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  const titles = Array.from({ length: TEMPLATE_LIMIT }, (_, index) => `Limit ${randomUUID().slice(0, 8)} ${String(index)}`);
  await saveTemplates(
    page,
    'Two-line mode',
    titles.map((title) => twoLineTemplate(title, '', 'Food', 'Cash', '100')),
  );
  const list = await openManaging(page);
  await expect(titlesShown(list)).toHaveCount(TEMPLATE_LIMIT);

  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await fillTemplate(dialog, twoLineTemplate(uniqueTitle('One too many'), '', 'Food', 'Cash', '100'), 'Two-line mode');
  await submit(dialog, 'Save');

  await expectRefusedTemplate(dialog);
  await expect(dialog.getByRole('alert')).toContainText(String(TEMPLATE_LIMIT));
  await closeDiscardingAndCount(page, dialog, TEMPLATE_LIMIT);
});
