import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  BOOKS_OPEN,
  drag,
  expectOrder,
  grip,
} from './accounts';
import { closeDialog, discardChanges, keepEditing } from './dialog';
import {
  accountChoice,
  entryForm,
  lineGroups,
  openEntryForm,
  submit,
  titleField,
  type Line,
} from './entries';
import {
  addDialog,
  addTemplateButton,
  deleteTemplateDialog,
  doneManaging,
  editTemplateDialog,
  expectLinesFilled,
  expectMoveSaved,
  expectListedInOrder,
  expectTwoLineFilled,
  fillFormFrom,
  fillTemplate,
  openList,
  openManaging,
  rowDelete,
  rowEdit,
  saveTemplate,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
  memoField,
  SALARY_LINES,
} from './entry-templates';
import { abortServerActions } from './routes';
import { liveRegions, setEntryFormMode } from './settings';
import { signIn } from './session';

async function startWithThree(page: Page): Promise<readonly [string, string, string]> {
  const titles = [uniqueTitle('Alpha'), uniqueTitle('Bravo'), uniqueTitle('Charlie')] as const;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(
    page,
    'Two-line mode',
    titles.map((title, index) => twoLineTemplate(title, `memo ${randomUUID()}`, 'Food', 'Cash', String((index + 1) * 1000))),
  );
  return titles;
}

test('adds a template from nothing, last in the list, with a blank amount allowed, and fills the form from it', async ({ page }) => {
  test.slow();
  const [first, second] = [uniqueTitle('Alpha'), uniqueTitle('Bravo')];
  const memo = `memo ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');

  await saveTemplates(page, 'Two-line mode', [
    twoLineTemplate(first, '', 'Food', 'Cash', '1000'),
    twoLineTemplate(second, memo, 'Transportation', 'Bank deposits', ''),
  ]);

  const list = await openList(page);
  await expectListedInOrder(list, [first, second]);
  await list.getByText(second, { exact: true }).click();
  await expect(titleField(form)).toHaveValue(second);
  await expect(memoField(form)).toHaveValue(memo);
  await expectTwoLineFilled(form, { debit: 'Transportation', credit: 'Bank deposits', amount: '' });
});

test('adds a Multi-line mode template with lines and a blank amount, and keeps its lines', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const lines: readonly Line[] = [
    { side: 'Debit', account: 'Cash', amount: '9000' },
    { side: 'Debit', account: 'Food', amount: '' },
    { side: 'Credit', account: 'Salary', amount: '12500' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Multi-line mode');

  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines }]);

  await fillFormFrom(page, title);
  await expectLinesFilled(form, lines);
});

test('edits a template\'s Title, memo and lines, opening the dialog filled with what it holds, and fills the form with the change', async ({ page }) => {
  test.slow();
  const [title] = await startWithThree(page);
  const renamed = uniqueTitle('Renamed');
  const memo = `edited memo ${randomUUID()}`;
  const list = await openManaging(page);

  await rowEdit(list, title).click();
  const dialog = editTemplateDialog(page);
  await expect(dialog).toBeVisible();
  await expect(titleField(dialog)).toHaveValue(title);
  await expect(accountChoice(dialog, 'Debit', 'Food')).toBeChecked();
  await expect(dialog.getByLabel('Amount')).toHaveValue('1000');
  await fillTemplate(dialog, twoLineTemplate(renamed, memo, 'Transportation', 'Bank deposits', '1750'), 'Two-line mode');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  const after = await openManaging(page);
  await expect(after.getByText(title, { exact: true })).toHaveCount(0);
  await expect(after.getByText(renamed, { exact: true })).toBeVisible();
  await doneManaging(after).click();
  await after.getByText(renamed, { exact: true }).click();
  const form = entryForm(page);
  await expect(memoField(form)).toHaveValue(memo);
  await expectTwoLineFilled(form, { debit: 'Transportation', credit: 'Bank deposits', amount: '1750' });
});

test('opens a template Two-line mode cannot hold in Multi-line mode when editing it, whatever the User\'s Entry form mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const lines = SALARY_LINES;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines }]);
  await setEntryFormMode(page, 'Two-line mode');
  await page.goto('/entries');

  const list = await openManaging(page);
  await rowEdit(list, title).click();

  const dialog = editTemplateDialog(page);
  await expect(dialog).toBeVisible();
  await expectLinesFilled(dialog, lines);
  await expect(lineGroups(dialog)).toHaveCount(3);
});

test('asks before losing changes to a template, keeps them on Keep editing, and discards them on Discard', async ({ page }) => {
  test.slow();
  const [title] = await startWithThree(page);
  const draft = uniqueTitle('Draft');
  const list = await openManaging(page);
  await rowEdit(list, title).click();
  const dialog = editTemplateDialog(page);
  await titleField(dialog).fill(draft);

  await closeDialog(dialog);
  await keepEditing(dialog, titleField(dialog), draft);

  await closeDialog(dialog);
  await discardChanges(dialog);

  const after = await openManaging(page);
  await expect(after.getByText(title, { exact: true })).toBeVisible();
  await expect(after.getByText(draft, { exact: true })).toHaveCount(0);
});

test('closes an unchanged template dialog at once, and an Add dialog holding input asks first', async ({ page }) => {
  test.slow();
  const [title] = await startWithThree(page);
  const list = await openManaging(page);

  await rowEdit(list, title).click();
  await expect(editTemplateDialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editTemplateDialog(page)).toBeHidden();

  const again = await openManaging(page);
  await addTemplateButton(again).click();
  const dialog = addDialog(page);
  const typed = uniqueTitle('Typed');
  await titleField(dialog).fill(typed);
  await closeDialog(dialog);
  await keepEditing(dialog, titleField(dialog), typed);
});

test('deletes a template only after confirming, and keeps it when the confirmation is cancelled', async ({ page }) => {
  test.slow();
  const [first, second] = await startWithThree(page);
  const list = await openManaging(page);

  await rowDelete(list, first).click();
  const confirm = deleteTemplateDialog(page);
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(confirm).toBeHidden();
  await expect((await openManaging(page)).getByText(first, { exact: true })).toBeVisible();

  await rowDelete(await openManaging(page), first).click();
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(confirm).toBeHidden();

  const after = await openManaging(page);
  await expect(after.getByText(first, { exact: true })).toHaveCount(0);
  await expect(after.getByText(second, { exact: true })).toBeVisible();
});

test('reorders templates by dragging a grip, saves on each drop, keeps the order after a reload, and puts a new template last', async ({ page }) => {
  test.slow();
  const [first, second, third] = await startWithThree(page);
  const list = await openManaging(page);
  await expectOrder(list, [first, second, third]);

  await drag(page, grip(list, third), grip(list, first));
  await expectOrder(list, [third, first, second]);
  await expectMoveSaved(list);

  await page.reload();
  const reloaded = await openList(page);
  await expectListedInOrder(reloaded, [third, first, second]);

  const fourth = uniqueTitle('Delta');
  await saveTemplate(page, twoLineTemplate(fourth, '', 'Food', 'Cash', '4000'), 'Two-line mode');
  await expectOrder(await openManaging(page), [third, first, second, fourth]);

  await page.reload();
  await expectListedInOrder(await openList(page), [third, first, second, fourth]);
});

test('reorders from the keyboard on the grip with Space and the arrows, announces where the template will land, and puts it back on Escape', async ({ page }) => {
  test.slow();
  const [first, second, third] = await startWithThree(page);
  const list = await openManaging(page);

  await grip(list, first).focus();
  await page.keyboard.press('Space');
  const regions = liveRegions(page.locator('body')).filter({ hasText: first });
  const announced = async (): Promise<string> => (await regions.allTextContents()).join('|');
  await expect.poll(() => regions.count(), { message: 'picking up announces the template' }).toBeGreaterThan(0);
  let previous = await announced();
  for (const move of [1, 2]) {
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(announced, { message: `move ${String(move)} announces where the template will land` })
      .not.toBe(previous);
    expect(await announced()).toContain(first);
    previous = await announced();
  }
  await page.keyboard.press('Escape');
  await expectOrder(list, [first, second, third]);

  await grip(list, first).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expectOrder(list, [second, third, first]);
  await expectMoveSaved(list);

  await page.reload();
  await expectListedInOrder(await openList(page), [second, third, first]);
});

test('tells the User a save failed and keeps the input of the dialog', async ({ page }) => {
  test.slow();
  const [title] = await startWithThree(page);
  const list = await openManaging(page);
  await rowEdit(list, title).click();
  const dialog = editTemplateDialog(page);
  await memoField(dialog).fill('kept input');
  await abortServerActions(page, '/entries');

  await submit(dialog, 'Save');

  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(memoField(dialog)).toHaveValue('kept input');
});

test('tells the User a delete failed and keeps the template listed', async ({ page }) => {
  test.slow();
  const [title, second] = await startWithThree(page);
  const list = await openManaging(page);
  await rowDelete(list, title).click();
  const confirm = deleteTemplateDialog(page);
  await abortServerActions(page, '/entries');

  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();

  await expect(confirm.getByRole('alert').or(list.getByRole('alert'))).toBeVisible();
  await expect(list.getByText(title, { exact: true })).toBeVisible();
  await expect(list.getByText(second, { exact: true })).toBeVisible();
  await page.reload();
  const after = await openList(page);
  await expect(after.getByText(title, { exact: true })).toBeVisible();
  await expect(after.getByText(second, { exact: true })).toBeVisible();
});

test('tells the User a move failed and keeps the order the list held', async ({ page }) => {
  test.slow();
  const [first, second, third] = await startWithThree(page);
  const list = await openManaging(page);
  await abortServerActions(page, '/entries');

  await drag(page, grip(list, third), grip(list, first));

  await expect(list.getByRole('alert')).toBeVisible();
  await expectOrder(list, [first, second, third]);
  await page.reload();
  await expectListedInOrder(await openList(page), [first, second, third]);
});
