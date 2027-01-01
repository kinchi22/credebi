import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayInBrowser } from './accounts';
import { fixToday } from './date-presets';
import { chooseDate, placeCaret, shownDay } from './day-input';
import { dayCell, monthHeading, TODAY, todayButton } from './day-picker';
import {
  accountChoice,
  accountTick,
  dateField,
  fillHeading,
  findAnAccount,
  listedEntry,
  memoOf,
  openEntryForm,
  submit,
  titleField,
} from './entries';
import { addEntryOnPastDay, openBooksForReset, resetButton, typeLines } from './entry-form-reset';
import { fillFormFrom, memoField, saveTemplates, twoLineTemplate, uniqueTitle } from './entry-templates';
import { holdServerActions, ENTRIES_PATH } from './routes';
import { MODES } from './sheet-tab-places';
import { type EntryFormMode } from './settings';

for (const mode of MODES) {
  test(`is unavailable in a form just opened in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);

    await expect(resetButton(form)).toBeDisabled();
    await expect(resetButton(form)).toHaveCSS('opacity', '0.5');
  });

  test(`stays unavailable with only Account picker search text in ${mode}`, async ({ page }) => {
    const form = await openBooksForReset(page, mode);
    await expect(resetButton(form)).toBeDisabled();
    const search = findAnAccount(page.getByRole('main'));

    await search.fill('ar');

    await expect(search).toHaveValue('ar');
    await expect(resetButton(form)).toBeDisabled();
  });
}

type Input = {
  readonly name: string;
  readonly mode: EntryFormMode;
  readonly type: (page: Page, form: Locator) => Promise<void>;
};

const INPUTS: readonly Input[] = [
  { name: 'a Description', mode: 'Two-line mode', type: (_page, form) => titleField(form).fill('Lunch') },
  { name: 'spaces in the Description', mode: 'Two-line mode', type: (_page, form) => titleField(form).fill('   ') },
  { name: 'a Memo', mode: 'Two-line mode', type: (_page, form) => memoField(form).fill('Half written') },
  { name: 'spaces in the Memo', mode: 'Multi-line mode', type: (_page, form) => memoField(form).fill('   ') },
  {
    name: 'a debit Account with no amount',
    mode: 'Two-line mode',
    type: (_page, form) => accountChoice(form, 'Debit', 'Food').check(),
  },
  {
    name: 'a credit Account with no amount',
    mode: 'Two-line mode',
    type: (_page, form) => accountChoice(form, 'Credit', 'Cash').check(),
  },
  { name: 'an amount', mode: 'Two-line mode', type: (_page, form) => form.getByLabel('Amount').fill('500') },
  {
    name: 'an added line with no amount',
    mode: 'Multi-line mode',
    type: (_page, form) => accountTick(form, 'Debit', 'Food').check(),
  },
  {
    name: 'a Date that is not today',
    mode: 'Two-line mode',
    type: async (page, form) => dateField(form).fill(await dayInBrowser(page, -3)),
  },
  {
    name: 'a half-typed Date',
    mode: 'Multi-line mode',
    type: (_page, form) => dateField(form).fill('202'),
  },
];

for (const input of INPUTS) {
  test(`is available with ${input.name} alone`, async ({ page }) => {
    const form = await openBooksForReset(page, input.mode);
    await expect(resetButton(form)).toBeDisabled();

    await input.type(page, form);

    await expect(resetButton(form)).toBeEnabled();
  });
}

for (const mode of MODES) {
  test(`is available with what a frequent entry filled in ${mode}`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Lunch');
    await openBooksForReset(page, mode);
    await saveTemplates(page, mode, [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
    const form = await openEntryForm(page, mode);
    await expect(resetButton(form)).toBeDisabled();

    await fillFormFrom(page, title);

    await expect(resetButton(form)).toBeEnabled();
  });
}

test('is unavailable again once a Two-line mode form is emptied by hand', async ({ page }) => {
  const form = await openBooksForReset(page, 'Two-line mode');
  const today = await dayInBrowser(page);
  await fillHeading(form, { day: await dayInBrowser(page, -3), title: 'Lunch', memo: 'Half written' });
  await form.getByLabel('Amount').fill('500');
  await expect(resetButton(form)).toBeEnabled();

  await titleField(form).fill('');
  await memoField(form).fill('');
  await form.getByLabel('Amount').fill('');
  await dateField(form).fill(today);

  await expect(resetButton(form)).toBeDisabled();
});

test('is unavailable again once a Multi-line mode form is emptied by hand', async ({ page }) => {
  const form = await openBooksForReset(page, 'Multi-line mode');
  await memoField(form).fill('Half written');
  await accountTick(form, 'Debit', 'Food').check();
  await expect(resetButton(form)).toBeEnabled();

  await memoField(form).fill('');
  await accountTick(form, 'Debit', 'Food').uncheck();

  await expect(resetButton(form)).toBeDisabled();
});

const PICKS = [
  { called: "today's cell", press: (page: Page) => dayCell(page, Number(TODAY.slice(-2))).click() },
  { called: 'the Today button', press: (page: Page) => todayButton(page).click() },
] as const;

for (const { called, press } of PICKS) {
  test(`is unavailable again once ${called} in the calendar brings Date back to today after a digit of it was deleted`, async ({ page }) => {
    await fixToday(page, TODAY);
    const form = await openBooksForReset(page, 'Two-line mode');
    const date = dateField(form);
    await expect(date).toHaveValue(shownDay(TODAY));
    await expect(resetButton(form)).toBeDisabled();

    await date.focus();
    await placeCaret(date, shownDay(TODAY).length);
    await page.keyboard.press('Backspace');

    await expect(date).toHaveValue(shownDay(TODAY).slice(0, -1));
    await expect(resetButton(form)).toBeEnabled();

    await chooseDate(form).click();
    await expect(monthHeading(page, TODAY.slice(0, 7).replace('-', '/'))).toBeVisible();
    await press(page);

    await expect(date).toHaveValue(shownDay(TODAY));
    await expect(resetButton(form)).toBeDisabled();
  });
}

test('is available on the day kept after Add entry, and unavailable once that day is reset', async ({ page }) => {
  const form = await openBooksForReset(page, 'Two-line mode');
  await addEntryOnPastDay(form, 'Two-line mode');

  await expect(resetButton(form)).toBeEnabled();
  await resetButton(form).click();

  await expect(dateField(form)).toHaveValue(shownDay(await dayInBrowser(page)));
  await expect(resetButton(form)).toBeDisabled();
});

test('is unavailable while the form reads Adding...', async ({ page }) => {
  const form = await openBooksForReset(page, 'Two-line mode');
  const memo = memoOf('Held');
  await memoField(form).fill(memo);
  await typeLines(form, 'Two-line mode', '500');
  await expect(resetButton(form)).toBeEnabled();
  const held = await holdServerActions(page, ENTRIES_PATH);

  await submit(form);

  await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();
  await expect(resetButton(form)).toBeDisabled();
  held.release();
  await expect(listedEntry(page, memo)).toHaveCount(1);
});
