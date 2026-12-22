import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  boxOf,
  BOOKS_OPEN,
  grip,
} from './accounts';
import { editDialog, entryForm, listedEntry, openEditEntry, openEntryForm, type Line, postEntries, titleField, twoLine } from './entries';
import {
  addTemplateButton,
  closeList,
  doneManaging,
  expectFormEmpty,
  expectListedInOrder,
  expectRowAmount,
  frequentButton,
  frequentList,
  manageButton,
  NO_AMOUNT,
  expectRowLacksAmount,
  expectRowWithoutAmount,
  openList,
  SALARY_LINES,
  saveTemplates,
  templateTitle,
  titlesShown,
  twoLineTemplate,
  uniqueTitle,
  rowDelete,
  rowEdit,
} from './entry-templates';
import { signIn } from './session';
import { PHONE, WIDE } from './viewport';

const shownAlone = (formatted: string): RegExp => new RegExp(`(?<![\\d,.])${formatted}(?![\\d,.])`);

async function startWithTwo(page: Parameters<typeof signIn>[0]): Promise<{ first: string; second: string }> {
  const first = uniqueTitle('Alpha');
  const second = uniqueTitle('Bravo');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [
    twoLineTemplate(first, `memo ${randomUUID()}`, 'Food', 'Cash', '1000'),
    twoLineTemplate(second, `memo ${randomUUID()}`, 'Transportation', 'Cash', '2000'),
  ]);
  return { first, second };
}

test('offers a Frequent entries button at the right of the New entry heading, named so, with the list closed until it is pressed', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');
  const form = entryForm(page);
  await expect(form).toBeVisible();

  const button = frequentButton(page);
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleName('Frequent entries');
  await expect(frequentList(page)).toBeHidden();

  const heading = await boxOf(page.getByRole('heading', { name: 'New entry', exact: true }), 'the New entry heading');
  const shown = await boxOf(button, 'the Frequent entries button');
  expect(shown.x, 'the button is at the right of the heading').toBeGreaterThan(heading.x + heading.width - 1);
  expect(Math.abs(shown.y + shown.height / 2 - (heading.y + heading.height / 2)), 'on the heading\'s row').toBeLessThan(heading.height);
});

test('opens and closes the list with the button and Escape, returning focus to the button', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');

  await frequentButton(page).click();
  await expect(frequentList(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(frequentList(page)).toBeHidden();
  await expect(frequentButton(page)).toBeFocused();

  await frequentButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(frequentList(page)).toBeVisible();
});

test('explains the empty list: what it is for and how to save one', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');

  const list = await openList(page);

  await expect(titlesShown(list)).toHaveCount(0);
  await expect(list.getByText('Save as frequent entry')).toBeVisible();
  await expect(manageButton(list)).toBeVisible();
});

test('shows each template as its Title and amount, with no Accounts, and offers Manage but no grip, Edit or Delete', async ({ page }) => {
  test.slow();
  const { first, second } = await startWithTwo(page);

  const list = await openList(page);

  await expectListedInOrder(list, [first, second]);
  await expectRowAmount(list, first, shownAlone('1,000'));
  await expectRowAmount(list, second, shownAlone('2,000'));
  await expect(list).not.toContainText('Food');
  await expect(list).not.toContainText('Cash');
  await expect(list).not.toContainText('Transportation');
  await expect(manageButton(list)).toBeVisible();
  await expect(list.getByRole('button', { name: /^Move /})).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);
  await expect(addTemplateButton(list)).toHaveCount(0);
});

test('shows the total of one Side for a template of more than one line on a Side when every amount is given', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines: SALARY_LINES }]);

  const list = await openList(page);

  await expectRowAmount(list, title, shownAlone('12,500'));
  await expectRowLacksAmount(list, title, new RegExp(NO_AMOUNT));
});

for (const [given, blank] of [['Debit', 'Credit'], ['Credit', 'Debit']] as const) {
  test(`shows the amount of the one ${given.toLowerCase()} line that gives one, for a template of one debit and one credit line`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('One side');
    const lines: readonly Line[] = [
      { side: given, account: given === 'Debit' ? 'Food' : 'Cash', amount: '1000' },
      { side: blank, account: blank === 'Debit' ? 'Food' : 'Cash', amount: '' },
    ];
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(page, 'Multi-line mode');
    await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines }]);

    const list = await openList(page);

    await expectRowAmount(list, title, shownAlone('1,000'));
    await expectRowLacksAmount(list, title, new RegExp(NO_AMOUNT));
  });
}

test('shows an em dash for a template with no amount given', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Varies');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Transportation', 'Bank deposits', '')]);

  const list = await openList(page);

  await expectRowWithoutAmount(list, title);
});

test('shows an em dash for a template of more than one line on a Side with only some amounts given', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Partial');
  const lines: readonly Line[] = [
    { side: 'Debit', account: 'Cash', amount: '9000' },
    { side: 'Debit', account: 'Food', amount: '' },
    { side: 'Credit', account: 'Salary', amount: '12500' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo: '', lines }]);

  const list = await openList(page);

  await expectRowWithoutAmount(list, title);
  await expectRowLacksAmount(list, title, shownAlone('9,000'));
  await expectRowLacksAmount(list, title, shownAlone('12,500'));
});

test('shows the same amount on a managing row', async ({ page }) => {
  test.slow();
  const { first, second } = await startWithTwo(page);
  const list = await openList(page);

  await manageButton(list).click();

  await expect(doneManaging(list)).toBeVisible();
  await expectRowAmount(list, first, shownAlone('1,000'));
  await expectRowAmount(list, second, shownAlone('2,000'));
});

test('opens the list as a popover anchored to the button from the wide width up', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(WIDE);
  await page.goto('/entries');
  const list = await openList(page);

  const button = await boxOf(frequentButton(page), 'the Frequent entries button');
  const box = await boxOf(list, 'the list');
  expect(box.x).toBeLessThanOrEqual(button.x + button.width);
  expect(box.x + box.width).toBeGreaterThanOrEqual(button.x);
  expect(box.y, 'the popover starts under the button').toBeGreaterThanOrEqual(button.y + button.height);
  expect(box.y - (button.y + button.height), 'and close under it').toBeLessThanOrEqual(24);
  expect(box.y + box.height, 'not reaching the foot of the page like a sheet').toBeLessThan(WIDE.height);
});

test('opens the list as a sheet from the foot of the page below the wide width, not covering the page whole', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(PHONE);
  await page.goto('/entries');
  const list = await openList(page);

  const box = await boxOf(list, 'the list');
  expect(box.y + box.height).toBeCloseTo(PHONE.height, 0);
  expect(box.y).toBeGreaterThan(0);
  expect(box.height).toBeLessThan(PHONE.height);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('shows Manage with grips, Edit and Delete on each row and Add at the foot, puts Done in place of Manage, and opens unmanaged again', async ({ page }) => {
  test.slow();
  const { first, second } = await startWithTwo(page);
  const list = await openList(page);

  await manageButton(list).click();

  await expect(doneManaging(list)).toBeVisible();
  await expect(manageButton(list)).toHaveCount(0);
  await expect(addTemplateButton(list)).toBeVisible();
  for (const title of [first, second]) {
    await expect(grip(list, title)).toBeVisible();
    await expect(rowEdit(list, title)).toBeVisible();
    await expect(rowDelete(list, title)).toBeVisible();
  }

  await doneManaging(list).click();
  await expect(manageButton(list)).toBeVisible();
  await expect(addTemplateButton(list)).toHaveCount(0);
  await expect(grip(list, first)).toHaveCount(0);

  await manageButton(list).click();
  await expect(doneManaging(list)).toBeVisible();
  await closeList(page);
  await openList(page);
  await expect(manageButton(frequentList(page))).toBeVisible();
  await expect(doneManaging(frequentList(page))).toHaveCount(0);
});

test('fills nothing while the list is managed, and fills the form once it is not', async ({ page }) => {
  test.slow();
  const { first } = await startWithTwo(page);
  const form = entryForm(page);
  const list = await openList(page);

  await manageButton(list).click();
  await templateTitle(list, first).click();

  await expect(list).toBeVisible();
  await expect(doneManaging(list)).toBeVisible();
  await expectFormEmpty(form);

  await doneManaging(list).click();
  await templateTitle(list, first).click();
  await expect(list).toBeHidden();
  await expect(titleField(form)).toHaveValue(first);
});

test('keeps the Frequent entries button out of Edit entry', async ({ page }) => {
  const memo = `Posted ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [twoLine({ day: '2026-09-15', memo })]);
  await page.goto('/entries');
  await expect(frequentButton(page)).toBeVisible();

  const dialog = await openEditEntry(listedEntry(page, memo));

  await expect(editDialog(page)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Frequent entries', exact: true })).toHaveCount(0);
});
