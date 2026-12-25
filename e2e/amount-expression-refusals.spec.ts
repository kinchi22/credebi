import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  chooseLines,
  INVALID_EXPRESSIONS,
  MULTI_LINE_AMOUNTS,
  NOT_WHOLE_NUMBERS,
  onlyAmount,
  openForm,
  REFUSED_AMOUNT,
  startTwoLineEntry,
  ZERO_EXPRESSIONS,
} from './amount-expressions';
import { amountField, expectAmounts, JUNE, main, openPlan, planBudget, saveButton, signInForBudget } from './budget';
import { validationMessage } from './day-input';
import {
  accountChoice,
  DAY,
  lineAmount,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  submit,
  titleField,
  twoLine,
} from './entries';
import { ENTRY_LOG } from './entry-surfaces';
import { addDialog, addTemplateButton, openManaging, uniqueTitle } from './entry-templates';
import { chooseLanguageAtSettings } from './language';
import { recordServerActionIds } from './routes';
import { signIn } from './session';
import { HANGUL, JAPANESE } from './typed-text';

const INVALID_PLAN_AMOUNT = 'Enter a whole number of 0 or more.';

const REFUSED_FREQUENT_AMOUNT =
  'The frequent entry was not saved. An amount must be a whole number above zero, such as 1000, with no decimal point or comma, or be left blank.';

const REFUSED_IN_AN_ENTRY = [...INVALID_EXPRESSIONS, ...ZERO_EXPRESSIONS, ...NOT_WHOLE_NUMBERS];

async function expectRefusedAmount(field: Locator, typed: string): Promise<void> {
  await expect(field).toHaveJSProperty('validationMessage', REFUSED_AMOUNT);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(typed);
}

for (const { called, typed } of REFUSED_IN_AN_ENTRY) {
  test(`refuses ${called} on Add entry, keeping it as typed and posting nothing`, async ({ page }) => {
    const { form } = await startTwoLineEntry(page);
    await onlyAmount(form).fill(typed);
    const sent = recordServerActionIds(page);

    await submit(form);

    await expectRefusedAmount(onlyAmount(form), typed);
    expect(sent().size).toBe(0);
    await page.reload();
    await expect(ENTRY_LOG.empty(page)).toBeVisible();
  });
}

test('refuses an invalid expression on Enter in its field as on submit', async ({ page }) => {
  const { form } = await startTwoLineEntry(page);
  await onlyAmount(form).fill('1200+');
  const sent = recordServerActionIds(page);

  await onlyAmount(form).press('Enter');

  await expectRefusedAmount(onlyAmount(form), '1200+');
  expect(sent().size).toBe(0);
});

test('refuses an invalid expression on one line of an Entry, pointing at it and posting nothing', async ({ page }) => {
  const form = await openForm(page, 'Multi-line mode');
  await chooseLines(form, MULTI_LINE_AMOUNTS);
  await lineAmount(form, 'Debit', 'Food').fill('1000+500');
  await lineAmount(form, 'Debit', 'Transportation').fill('2(3+4)');
  await lineAmount(form, 'Credit', 'Cash').fill('1500');
  const sent = recordServerActionIds(page);

  await submit(form);

  await expectRefusedAmount(lineAmount(form, 'Debit', 'Transportation'), '2(3+4)');
  expect(sent().size).toBe(0);
});

for (const mode of ['Two-line mode', 'Multi-line mode'] as const) {
  test(`refuses an invalid amount in Edit entry in ${mode}, keeping the dialog and saving nothing`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const memo = memoOf('Refused edit');
    await postEntries(page, [twoLine({ day: DAY, memo })]);
    await openEntryForm(page, mode);
    const dialog = await openEditEntry(listedEntry(page, memo));
    const field = mode === 'Two-line mode' ? onlyAmount(dialog) : lineAmount(dialog, 'Debit', 'Food');
    const sent = recordServerActionIds(page);

    for (const typed of ['2(3+4)', '500-500', '12.5']) {
      await field.fill(typed);
      await submit(dialog, 'Save');

      await expectRefusedAmount(field, typed);
      await expect(dialog).toBeVisible();
    }
    expect(sent().size).toBe(0);
  });
}

for (const { language, name, label, script } of [
  { language: 'ko', name: 'Korean', label: '\uAE08\uC561', script: HANGUL },
  { language: 'ja', name: 'Japanese', label: '\u91D1\u984D', script: JAPANESE },
] as const) {
  test(`says what an amount takes in ${name} when it refuses one`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await chooseLanguageAtSettings(page, language);
    await page.goto(ENTRY_LOG.path);
    const form = page.locator('form').filter({ has: page.getByLabel(label, { exact: true }) });
    const field = form.getByLabel(label, { exact: true });

    await field.fill('1200+');
    await form.locator('button[type="submit"]').click();

    await expect.poll(() => validationMessage(field)).toMatch(script);
    const message = await validationMessage(field);
    expect(message).toContain('0');
    expect(message).not.toContain(REFUSED_AMOUNT);
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('1200+');
  });
}

test('keeps the browser message for a required amount left blank', async ({ page }) => {
  const { form } = await startTwoLineEntry(page);

  await submit(form);

  await expect(onlyAmount(form)).toHaveJSProperty('validationMessage', 'Please fill out this field.');
  await expect(onlyAmount(form)).toBeFocused();
});

test('shows no message on leaving an entry field that holds an invalid expression', async ({ page }) => {
  const { form } = await startTwoLineEntry(page);

  for (const { typed } of [...INVALID_EXPRESSIONS, ...ZERO_EXPRESSIONS]) {
    await onlyAmount(form).fill(typed);
    await onlyAmount(form).blur();

    await expect(onlyAmount(form)).toHaveValue(typed);
    await expect(form.getByRole('alert')).toHaveCount(0);
  }
});

async function openFrequentEntry(page: Page): Promise<Locator> {
  await openForm(page, 'Two-line mode');
  const list = await openManaging(page);
  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await titleField(dialog).fill(uniqueTitle('Refused'));
  await accountChoice(dialog, 'Debit', 'Food').check();
  await accountChoice(dialog, 'Credit', 'Cash').check();
  return dialog;
}

async function expectRefusedFrequentAmount(dialog: Locator, typed: string): Promise<void> {
  await onlyAmount(dialog).fill(typed);
  await submit(dialog, 'Save');

  await expect(dialog.getByRole('alert')).toHaveText(REFUSED_FREQUENT_AMOUNT);
  await expect(dialog).toBeVisible();
  await expect(onlyAmount(dialog)).toHaveValue(typed);
}

test('refuses an invalid or zero expression in the frequent entry dialog, keeping it as typed and sending nothing', async ({ page }) => {
  test.slow();
  const dialog = await openFrequentEntry(page);
  const sent = recordServerActionIds(page);

  for (const { typed } of [...INVALID_EXPRESSIONS, ...ZERO_EXPRESSIONS]) {
    await expectRefusedFrequentAmount(dialog, typed);
    expect(sent().size, typed).toBe(0);
  }
});

test('refuses a plain decimal and a plain grouped number in the frequent entry dialog', async ({ page }) => {
  const dialog = await openFrequentEntry(page);

  for (const { typed } of NOT_WHOLE_NUMBERS) {
    await expectRefusedFrequentAmount(dialog, typed);
  }
});

test('shows no message on leaving a frequent entry amount that holds an invalid expression', async ({ page }) => {
  const dialog = await openFrequentEntry(page);

  await onlyAmount(dialog).fill('1200+');
  await onlyAmount(dialog).blur();

  await expect(onlyAmount(dialog)).toHaveValue('1200+');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test('refuses an invalid amount in the Budget plan with its own message, keeping it as typed and saving nothing', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '1000' });
  await openPlan(page, JUNE);
  const address = page.url();
  const sent = recordServerActionIds(page);

  for (const { typed } of [...INVALID_EXPRESSIONS, ...NOT_WHOLE_NUMBERS]) {
    await amountField(page, 'Food').fill(typed);
    await saveButton(page).click();

    await expect
      .poll(async () => {
        const shownByField = await validationMessage(amountField(page, 'Food'));
        const shownByPlan = await main(page).getByRole('alert').filter({ hasText: INVALID_PLAN_AMOUNT }).count();
        return shownByField !== '' || shownByPlan > 0;
      }, typed)
      .toBe(true);
    await expect(page).toHaveURL(address);
    await expect(amountField(page, 'Food')).toHaveValue(typed);
  }

  expect(sent().size).toBe(0);
  await page.reload();
  await expectAmounts(page, { Food: 1000 });
});

test('shows no message on leaving a Budget amount that holds an invalid expression', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);

  await amountField(page, 'Food').fill('1200+');
  await amountField(page, 'Food').blur();

  await expect(amountField(page, 'Food')).toHaveValue('1200+');
  await expect(main(page).getByRole('alert')).toHaveCount(0);
});
