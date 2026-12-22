import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addAccount, BOOKS_OPEN, dayInBrowser, remove, showSettings } from './accounts';
import { shownDay } from './day-input';
import { discardDialog, keepEditing } from './dialog';
import {
  accountChoice,
  accountTick,
  added,
  DAY,
  entryForm,
  expectListed,
  fillHeading,
  lineAmount,
  lineGroup,
  lineGroups,
  listedEntry,
  notActiveMark,
  openEntryForm,
  submit,
  titleField,
  type Line,
} from './entries';
import { ENTRY_LOG } from './entry-surfaces';
import {
  addEntryButton,
  chooseTemplate,
  expectFormEmpty,
  expectLinesFilled,
  expectTwoLineFilled,
  fillFormFrom,
  frequentList,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
  type Template,
  memoField,
  SALARY_LINES,
} from './entry-templates';
import { NEEDS_MULTI_LINE_MODE } from './help-tip';
import { addAgainButton, repeatedEntryDialog } from './repeated-entry';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';

const LATER_DAY = '2026-09-25';

async function start(page: Page, mode: EntryFormMode, templates: readonly Template[]): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, mode);
  await saveTemplates(page, mode, templates);
  return form;
}

test('fills the Title, memo, Accounts and amount of the Two-line mode form from a template, keeps the form\'s day, closes the list, and posts nothing', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Lunch');
  const memo = `Lunch memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Food', 'Cash', '8000')]);
  await fillHeading(form, { day: DAY, memo: '' });
  await expect(ENTRY_LOG.empty(page)).toBeVisible();

  await fillFormFrom(page, title);

  await expect(titleField(form)).toHaveValue(title);
  await expect(memoField(form)).toHaveValue(memo);
  await expect(form.getByLabel('Date')).toHaveValue(shownDay(DAY));
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '8000' });
  await expect(frequentList(page)).toBeHidden();
  await expect(page.getByTestId('entry')).toHaveCount(0);
});

test('puts focus on Add when every amount is given, and Enter posts the filled Entry on the form\'s day, in Two-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Coffee');
  const memo = `Coffee memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Food', 'Cash', '4500')]);
  await fillHeading(form, { day: DAY, memo: '' });

  await fillFormFrom(page, title);
  await expect(addEntryButton(form)).toBeFocused();
  await page.keyboard.press('Enter');

  const posted = listedEntry(page, memo);
  await expect(posted).toHaveCount(1);
  await expect(posted).toContainText(DAY);
  await expect(posted).toContainText('4,500');
});

test('fills every line of a template into the Multi-line mode form, keeps the day, focuses Add, and posts it with Enter', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const memo = `Pay memo ${randomUUID()}`;
  const form = await start(page, 'Multi-line mode', [{ title, memo, lines: SALARY_LINES }]);
  await fillHeading(form, { day: LATER_DAY, memo: '' });

  await fillFormFrom(page, title);

  await expect(titleField(form)).toHaveValue(title);
  await expect(memoField(form)).toHaveValue(memo);
  await expect(form.getByLabel('Date')).toHaveValue(shownDay(LATER_DAY));
  await expectLinesFilled(form, SALARY_LINES);
  await expect(addEntryButton(form)).toBeFocused();
  await page.keyboard.press('Enter');

  const posted = listedEntry(page, memo);
  await expect(posted).toHaveCount(1);
  await expect(posted).toContainText(LATER_DAY);
  await expect(posted.getByTestId('entry-line')).toHaveCount(3);
});

test('fills a template of one debit and one credit into Multi-line mode as two lines', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Tea');
  const form = await start(page, 'Multi-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '2200')]);

  await fillFormFrom(page, title);

  await expectLinesFilled(form, [
    { side: 'Debit', account: 'Food', amount: '2200' },
    { side: 'Credit', account: 'Cash', amount: '2200' },
  ]);
});

test('leaves a blank amount empty in Two-line mode, puts focus on it, and posts once it is typed', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Taxi');
  const memo = `Taxi memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Food', 'Cash', '')]);
  await fillHeading(form, { day: DAY, memo: '' });

  await fillFormFrom(page, title);

  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '' });
  await expect(form.getByLabel('Amount')).toBeFocused();
  await page.keyboard.type('7300');
  await submit(form);
  const posted = listedEntry(page, memo);
  await expect(posted).toHaveCount(1);
  await expect(posted).toContainText('7,300');
});

test('leaves a blank amount empty in Multi-line mode and puts focus on the first blank amount', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Split');
  const lines: readonly Line[] = [
    { side: 'Debit', account: 'Food', amount: '500' },
    { side: 'Debit', account: 'Cash', amount: '' },
    { side: 'Credit', account: 'Salary', amount: '1500' },
  ];
  const form = await start(page, 'Multi-line mode', [{ title, memo: '', lines }]);

  await fillFormFrom(page, title);

  await expectLinesFilled(form, lines);
  await expect(lineAmount(form, 'Debit', 'Cash')).toBeFocused();
  await page.keyboard.type('1000');
  await expect(lineAmount(form, 'Debit', 'Cash')).toHaveValue('1000');
});

test('asks before replacing the User\'s own input, keeps it on Keep editing, and replaces it on Discard', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Dinner');
  const memo = `Dinner memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Food', 'Cash', '9000')]);
  const own = `My own memo ${randomUUID()}`;
  await memoField(form).fill(own);

  await chooseTemplate(page, title);
  const question = discardDialog(page);
  await expect(question).toBeVisible();
  await keepEditing(form, memoField(form), own);
  await expect(titleField(form)).toHaveValue('');

  await chooseTemplate(page, title);
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(question).toBeHidden();

  await expect(memoField(form)).toHaveValue(memo);
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: '9000' });
});

test('asks nothing before filling an empty form, a form holding only a changed day, or a form holding exactly what a template filled, and asks once the filled form is edited', async ({ page }) => {
  test.slow();
  const first = uniqueTitle('Alpha');
  const second = uniqueTitle('Bravo');
  const firstMemo = `Alpha memo ${randomUUID()}`;
  const secondMemo = `Bravo memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [
    twoLineTemplate(first, firstMemo, 'Food', 'Cash', '1000'),
    twoLineTemplate(second, secondMemo, 'Transportation', 'Bank deposits', '2000'),
  ]);
  const question = discardDialog(page);

  await fillFormFrom(page, first);
  await expect(memoField(form)).toHaveValue(firstMemo);

  await form.getByLabel('Date').fill(LATER_DAY);
  await fillFormFrom(page, second);
  await expect(memoField(form)).toHaveValue(secondMemo);
  await expect(form.getByLabel('Date')).toHaveValue(shownDay(LATER_DAY));
  await expectTwoLineFilled(form, { debit: 'Transportation', credit: 'Bank deposits', amount: '2000' });

  await fillFormFrom(page, first);
  await expect(memoField(form)).toHaveValue(firstMemo);
  await expect(question).toHaveCount(0);

  await form.getByLabel('Amount').fill('1100');
  await chooseTemplate(page, second);
  await expect(question).toBeVisible();
  await expect(form.getByLabel('Amount')).toHaveValue('1100');
});

test('lets the User change anything a template filled before adding', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Snack');
  const memo = `Snack memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Food', 'Cash', '1500')]);
  await fillHeading(form, { day: DAY, memo: '' });

  await fillFormFrom(page, title);
  const edited = `${memo} edited`;
  await memoField(form).fill(edited);
  await form.getByLabel('Amount').fill('1800');
  await submit(form);

  const posted = listedEntry(page, edited);
  await expect(posted).toHaveCount(1);
  await expect(posted).toContainText('1,800');
});

test('leaves the Two-line mode form as it is and says it needs Multi-line mode for a template with more than one line on a Side, then fills it in Multi-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Pay');
  const memo = `Pay memo ${randomUUID()}`;
  await start(page, 'Multi-line mode', [{ title, memo, lines: SALARY_LINES }]);
  await setEntryFormMode(page, 'Two-line mode');
  await page.goto('/entries');
  const form = entryForm(page);
  await expect(form).toBeVisible();

  await chooseTemplate(page, title);

  await expect(page.getByText(NEEDS_MULTI_LINE_MODE, { exact: true })).toBeVisible();
  await expectFormEmpty(form);
  await expectTwoLineFilled(form, { debit: undefined, credit: undefined, amount: '' });

  await setEntryFormMode(page, 'Multi-line mode');
  await page.goto('/entries');
  await fillFormFrom(page, title);
  await expectLinesFilled(entryForm(page), SALARY_LINES);
});

test('fills a template naming an Account not active on the form\'s day, marks it, and posts nothing until the day changes, in Two-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Future');
  const memo = `Future memo ${randomUUID()}`;
  const wallet = added('Future wallet');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: wallet.added });
  const form = await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, memo, wallet, 'Cash', '600')]);
  await fillHeading(form, { day: DAY, memo: '' });

  await fillFormFrom(page, title);

  const slot = lineGroup(form, 'Debit', wallet);
  await expect(slot).toBeVisible();
  await expect(slot).toContainText(wallet.added);
  await expect(notActiveMark(slot)).toBeVisible();
  await expect(accountChoice(form, 'Credit', 'Cash')).toBeChecked();
  await expect(form.getByLabel('Amount')).toHaveValue('600');
  await submit(form);
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(listedEntry(page, memo)).toHaveCount(0);

  const today = await dayInBrowser(page);
  await form.getByLabel('Date').fill(today);
  await expect(notActiveMark(lineGroup(form, 'Debit', wallet))).toHaveCount(0);
  await expect(accountChoice(form, 'Debit', wallet.added)).toBeChecked();
  await submit(form);
  await expectListed(page, memo, today, [
    { account: wallet.added, amount: '600' },
    { account: 'Cash', amount: '600' },
  ]);
});

test('fills a template naming an Account not active on the form\'s day, marks that line, and posts nothing until the day changes, in Multi-line mode', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Future');
  const memo = `Future memo ${randomUUID()}`;
  const wallet = added('Future wallet');
  const lines: readonly Line[] = [
    { side: 'Debit', account: wallet, amount: '600' },
    { side: 'Credit', account: 'Cash', amount: '600' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: wallet.added });
  const form = await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo, lines }]);
  await fillHeading(form, { day: DAY, memo: '' });

  await fillFormFrom(page, title);

  await expectLinesFilled(form, lines, wallet);
  await expect(notActiveMark(lineGroup(form, 'Debit', wallet))).toBeVisible();
  await expect(notActiveMark(lineGroup(form, 'Credit', 'Cash'))).toHaveCount(0);
  await submit(form);
  await expect(form.getByRole('alert')).toBeVisible();
  await expect(listedEntry(page, memo)).toHaveCount(0);

  const today = await dayInBrowser(page);
  await form.getByLabel('Date').fill(today);
  await expect(notActiveMark(lineGroup(form, 'Debit', wallet))).toHaveCount(0);
  await submit(form);
  await expectListed(page, memo, today, [
    { account: wallet.added, amount: '600' },
    { account: 'Cash', amount: '600' },
  ]);
});

async function removeAccountNamedByTemplate(page: Page, name: string): Promise<void> {
  await showSettings(page);
  await remove(page, 'Assets', name);
  await page.goto('/entries');
  await expect(entryForm(page)).toBeVisible();
}

test('fills the rest of a Two-line mode template whose Account was removed and leaves that Side to choose', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Gone');
  const memo = `Gone memo ${randomUUID()}`;
  const spare = added('Spare wallet');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: spare.added, activeFrom: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, memo, spare, 'Cash', '700')]);
  await removeAccountNamedByTemplate(page, spare.added);
  const form = entryForm(page);

  await fillFormFrom(page, title);

  await expect(titleField(form)).toHaveValue(title);
  await expect(memoField(form)).toHaveValue(memo);
  await expectTwoLineFilled(form, { debit: undefined, credit: 'Cash', amount: '700' });
});

test('fills the other lines of a Multi-line mode template whose Account was removed, and says a line was left out', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Gone');
  const memo = `Gone memo ${randomUUID()}`;
  const spare = added('Spare wallet');
  const lines: readonly Line[] = [
    { side: 'Debit', account: spare, amount: '700' },
    { side: 'Debit', account: 'Food', amount: '300' },
    { side: 'Credit', account: 'Cash', amount: '1000' },
  ];
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addAccount(page, 'Assets', { name: spare.added, activeFrom: BOOKS_OPEN });
  await openEntryForm(page, 'Multi-line mode');
  await saveTemplates(page, 'Multi-line mode', [{ title, memo, lines }]);
  await removeAccountNamedByTemplate(page, spare.added);
  const form = entryForm(page);

  await fillFormFrom(page, title);

  await expect(lineGroups(form)).toHaveCount(2);
  await expect(lineAmount(form, 'Debit', 'Food')).toHaveValue('300');
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('1000');
  await expect(accountTick(form, 'Debit', 'Food')).toBeChecked();
  await expect(form.getByText(/left out/i)).toBeVisible();
});

test('posts the same template twice as two Entries', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Bus');
  const memo = `Bus memo ${randomUUID()}`;
  const form = await start(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Transportation', 'Cash', '1400')]);
  await fillHeading(form, { day: DAY, memo: '' });

  for (const posted of [1, 2]) {
    await fillFormFrom(page, title);
    await expect(addEntryButton(form)).toBeFocused();
    await page.keyboard.press('Enter');
    if (posted === 2) await addAgainButton(repeatedEntryDialog(page)).click();
    await expect(listedEntry(page, memo)).toHaveCount(posted);
  }
});
