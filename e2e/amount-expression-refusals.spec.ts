import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  chooseLines,
  INVALID_EXPRESSIONS,
  MULTI_LINE_AMOUNTS,
  NOT_WHOLE_NUMBERS,
  onlyAmount,
  openForm,
  openFrequentEntry,
  OVERSIZED_PLAIN_AMOUNTS,
  REFUSED_AMOUNT,
  SPACED_EXPRESSIONS,
  startTwoLineEntry,
  ZERO_EXPRESSIONS,
} from './amount-expressions';
import { amountField, expectAmounts, JUNE, main, openPlan, planBudget, saveButton, signInForBudget } from './budget';
import { expectRefusedAs, validationMessage } from './day-input';
import { closeDiscarding } from './dialog';
import { LARGEST_AMOUNT } from './difference-fill';
import {
  DAY,
  lineAmount,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  submit,
  twoLine,
} from './entries';
import { ENTRY_LOG } from './entry-surfaces';
import { memoField, openManaging, titlesShown, uniqueTitle } from './entry-templates';
import { chooseLanguageAtSettings } from './language';
import { recordServerActionIds } from './routes';
import { signIn } from './session';
import { waitFrames } from './viewport';

const INVALID_PLAN_AMOUNT = 'Enter a whole number of 0 or more.';

const REFUSED_FREQUENT_AMOUNT =
  'The frequent entry was not saved. An amount must be a whole number above zero, such as 1000, with no decimal point or comma, or be left blank.';

const PATTERN_REFUSAL = 'Please match the requested format.';

const PLAN_TOO_LARGE =
  'Total revenue or total expenses is larger than an amount can be. Lower the amounts to save.';

const FRAMES_TO_REPORT = 10;

const REFUSED_ON_SUBMIT_ALONE = [...SPACED_EXPRESSIONS, ...OVERSIZED_PLAIN_AMOUNTS];

const REFUSED_IN_AN_ENTRY = [
  ...INVALID_EXPRESSIONS,
  ...ZERO_EXPRESSIONS,
  ...NOT_WHOLE_NUMBERS,
  ...REFUSED_ON_SUBMIT_ALONE,
];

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

for (const { called, typed } of REFUSED_ON_SUBMIT_ALONE) {
  test(`refuses ${called} on one line of an Entry, pointing at it and posting nothing`, async ({ page }) => {
    const form = await openForm(page, 'Multi-line mode');
    await chooseLines(form, MULTI_LINE_AMOUNTS);
    await lineAmount(form, 'Debit', 'Food').fill('1000');
    await lineAmount(form, 'Debit', 'Transportation').fill(typed);
    await lineAmount(form, 'Credit', 'Cash').fill('1500');
    const sent = recordServerActionIds(page);

    await submit(form);

    await expectRefusedAmount(lineAmount(form, 'Debit', 'Transportation'), typed);
    expect(sent().size).toBe(0);
  });
}

for (const mode of ['Two-line mode', 'Multi-line mode'] as const) {
  test(`refuses an invalid amount in Edit entry in ${mode}, keeping the dialog and saving nothing`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const memo = memoOf('Refused edit');
    await postEntries(page, [twoLine({ day: DAY, memo })]);
    await openEntryForm(page, mode);
    const dialog = await openEditEntry(listedEntry(page, memo));
    const field = mode === 'Two-line mode' ? onlyAmount(dialog) : lineAmount(dialog, 'Debit', 'Food');
    const sent = recordServerActionIds(page);

    const refused = ['2(3+4)', '500-500', '12.5', ...REFUSED_ON_SUBMIT_ALONE.map(({ typed }) => typed)];
    for (const typed of refused) {
      await field.fill(typed);
      await submit(dialog, 'Save');

      await expectRefusedAmount(field, typed);
      await expect(dialog).toBeVisible();
    }
    expect(sent().size).toBe(0);
  });
}

for (const { language, name, label } of [
  { language: 'ko', name: 'Korean', label: '\uAE08\uC561' },
  { language: 'ja', name: 'Japanese', label: '\u91D1\u984D' },
] as const) {
  test(`says what an amount takes in ${name} when it refuses one`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await chooseLanguageAtSettings(page, language);
    await page.goto(ENTRY_LOG.path);
    const form = page.locator('form').filter({ has: page.getByLabel(label, { exact: true }) });
    const field = form.getByLabel(label, { exact: true });

    await field.fill('1200+');
    await form.locator('button[type="submit"]').click();

    await expectRefusedAs(field, language, REFUSED_AMOUNT, '0');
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

async function expectNothingReportedOnLeaving(field: Locator, next: Locator, typed: string): Promise<void> {
  await field.fill(typed);
  await next.focus();
  await waitFrames(field.page(), FRAMES_TO_REPORT);

  await expect(next, typed).toBeFocused();
  await expect(field).toHaveValue(typed);
}

test('shows no message on leaving an entry field that holds an invalid expression', async ({ page }) => {
  const { form } = await startTwoLineEntry(page);

  for (const { typed } of [...INVALID_EXPRESSIONS, ...ZERO_EXPRESSIONS]) {
    await expectNothingReportedOnLeaving(onlyAmount(form), memoField(form), typed);
    await expect(form.getByRole('alert')).toHaveCount(0);
  }
});

test('shows no message on leaving an Edit entry amount that holds an invalid expression', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const memo = memoOf('Left invalid');
  await postEntries(page, [twoLine({ day: DAY, memo })]);
  await openEntryForm(page, 'Two-line mode');
  const dialog = await openEditEntry(listedEntry(page, memo));

  await expectNothingReportedOnLeaving(onlyAmount(dialog), memoField(dialog), '1200+');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

async function openRefusedEntry(page: Page): Promise<Locator> {
  return openFrequentEntry(page, 'Two-line mode', uniqueTitle('Refused'));
}

async function expectRefusedFrequentAmount(dialog: Locator, typed: string): Promise<void> {
  await onlyAmount(dialog).fill(typed);
  await submit(dialog, 'Save');

  await expect(dialog.getByRole('alert')).toHaveText(REFUSED_FREQUENT_AMOUNT);
  await expect(dialog).toBeVisible();
  await expect(onlyAmount(dialog)).toHaveValue(typed);
}

async function expectNoFrequentEntrySaved(dialog: Locator): Promise<void> {
  await closeDiscarding(dialog);
  await expect(titlesShown(await openManaging(dialog.page()))).toHaveCount(0);
}

for (const { called, typed } of [...INVALID_EXPRESSIONS, ...ZERO_EXPRESSIONS, ...SPACED_EXPRESSIONS]) {
  test(`refuses ${called} in the frequent entry dialog, keeping it as typed and sending nothing`, async ({ page }) => {
    const dialog = await openRefusedEntry(page);
    const sent = recordServerActionIds(page);

    await expectRefusedFrequentAmount(dialog, typed);

    expect(sent().size).toBe(0);
    await expectNoFrequentEntrySaved(dialog);
  });
}

for (const { called, typed } of NOT_WHOLE_NUMBERS) {
  test(`refuses ${called} in the frequent entry dialog, saving nothing`, async ({ page }) => {
    const dialog = await openRefusedEntry(page);

    await expectRefusedFrequentAmount(dialog, typed);

    await expectNoFrequentEntrySaved(dialog);
  });
}

test('shows no message on leaving a frequent entry amount that holds an invalid expression', async ({ page }) => {
  const dialog = await openRefusedEntry(page);

  await expectNothingReportedOnLeaving(onlyAmount(dialog), memoField(dialog), '1200+');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

async function refusalShownByPlan(page: Page, alerts: readonly string[]): Promise<boolean> {
  const field = amountField(page, 'Food');
  const message = await validationMessage(field);
  const title = await field.getAttribute('title');
  const byBrowser = (message === PATTERN_REFUSAL && title === INVALID_PLAN_AMOUNT) || message === INVALID_PLAN_AMOUNT;
  if (byBrowser && (await field.and(page.locator(':focus')).count()) > 0) return true;
  const shown = await main(page).getByRole('alert').allTextContents();
  return shown.some((text) => alerts.includes(text));
}

for (const { called, typed } of [...INVALID_EXPRESSIONS, ...NOT_WHOLE_NUMBERS]) {
  const alerts = typed.startsWith(LARGEST_AMOUNT) ? [INVALID_PLAN_AMOUNT, PLAN_TOO_LARGE] : [INVALID_PLAN_AMOUNT];

  test(`refuses ${called} in the Budget plan with its own message, keeping it as typed and saving nothing`, async ({ page }) => {
    await signInForBudget(page);
    await planBudget(page, JUNE, { Food: '1000' });
    await openPlan(page, JUNE);
    const address = page.url();
    const sent = recordServerActionIds(page);

    await amountField(page, 'Food').fill(typed);
    await saveButton(page).click();

    await expect.poll(() => refusalShownByPlan(page, alerts)).toBe(true);
    await expect(page).toHaveURL(address);
    await expect(amountField(page, 'Food')).toHaveValue(typed);
    expect(sent().size).toBe(0);
    await page.reload();
    await expectAmounts(page, { Food: 1000 });
  });
}

test('shows no message on leaving a Budget amount that holds an invalid expression', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);

  await expectNothingReportedOnLeaving(amountField(page, 'Food'), amountField(page, 'Salary'), '1200+');
  await expect(main(page).getByRole('alert')).toHaveCount(0);
});
