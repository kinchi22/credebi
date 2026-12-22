import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import { clickScrim, discardDialog } from './dialog';
import {
  accountChoice,
  AMOUNT,
  DAY,
  deleteListed,
  editMemo,
  entryForm,
  fillHeading,
  listedEntry,
  nameOf,
  openEntryForm,
  postEntries,
  submit,
  submitMultiLineEntry,
  submitTwoLineEntry,
  submitTwoLineEntryOnPhone,
  titled,
  titleField,
  TWELVE_THOUSAND_FIVE_HUNDRED,
  type MultiLineEntry,
  type TwoLineEntry,
} from './entries';
import {
  addEntryButton,
  expectFormEmpty,
  expectTwoLineFilled,
  fillFormFrom,
  memoField,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { chooseLanguageAtSettings, type Language } from './language';
import { expectFormTakesInput } from './loading-indicator';
import { connectBooks, postEntry } from './mcp';
import { test as mcpTest } from './oauth';
import { addAgainButton, repeatedEntryDialog } from './repeated-entry';
import { abortServerActions, holdServerActions, loseServerActionReplies, SETTINGS_URL } from './routes';
import { signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { sidebar } from './sidebar';
import { cancelButton } from './user-deletion';
import { expectWithinPhone, PHONE } from './viewport';

const ENTRIES_PATH = '/entries';

const OTHER_DAY = '2026-09-16';

const UNAVAILABLE = 'The entry could not be saved just now. Try again.';

const UNBALANCED = 'Debits and credits must balance. Check the amount on each side.';

const anEntry = (): TwoLineEntry => titled(uniqueTitle('Lunch'), `Lunch memo ${randomUUID()}`);

const asLines = (entry: TwoLineEntry, creditAmount = entry.amount): MultiLineEntry => ({
  day: entry.day,
  title: entry.title ?? '',
  memo: entry.memo,
  lines: [
    { side: 'Debit', account: entry.debitAccount, amount: entry.amount },
    { side: 'Credit', account: entry.creditAccount, amount: creditAmount },
  ],
});

async function expectListedTimes(page: Page, entry: { readonly memo: string }, times: number): Promise<void> {
  await expect(listedEntry(page, entry.memo)).toHaveCount(times);
}

async function reloadDiscardingInput(page: Page): Promise<void> {
  page.once('dialog', (warning) => void warning.accept());
  await page.reload();
  await expectFormTakesInput(entryForm(page));
}

async function openBooks(
  page: Page,
  posted: readonly (TwoLineEntry | MultiLineEntry)[],
  mode: EntryFormMode = 'Two-line mode',
): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, posted);
  const form = await openEntryForm(page, mode);
  for (const entry of posted) await expectListedTimes(page, entry, 1);
  return form;
}

async function expectQuestion(page: Page): Promise<Locator> {
  const question = repeatedEntryDialog(page);
  await expect(question).toBeVisible();
  return question;
}

async function submitRepeat(page: Page, form: Locator, entry: TwoLineEntry): Promise<Locator> {
  await submitTwoLineEntry(form, entry);
  return expectQuestion(page);
}

async function submitBySubmitKeyInMemo(page: Page, form: Locator, entry: TwoLineEntry): Promise<Locator> {
  await fillHeading(form, entry);
  await accountChoice(form, 'Debit', nameOf(entry.debitAccount)).check();
  await accountChoice(form, 'Credit', nameOf(entry.creditAccount)).check();
  await form.getByLabel('Amount').fill(entry.amount);
  await memoField(form).press('Enter');
  return expectQuestion(page);
}

async function expectInputKept(form: Locator, entry: TwoLineEntry): Promise<void> {
  await expect(form.getByLabel('Date')).toHaveValue(shownDay(entry.day));
  await expect(titleField(form)).toHaveValue(entry.title ?? '');
  await expect(memoField(form)).toHaveValue(entry.memo);
  await expectTwoLineFilled(form, { debit: entry.debitAccount, credit: entry.creditAccount, amount: entry.amount });
}

async function expectSavedShown(question: Locator, entry: TwoLineEntry): Promise<void> {
  await expect(question).toContainText(entry.day);
  await expect(question).toContainText(entry.title ?? '');
  await expect(question).toContainText(entry.memo);
  await expect(question).toContainText(TWELVE_THOUSAND_FIVE_HUNDRED);
}

async function loseTheReply(page: Page, entry: TwoLineEntry): Promise<Locator> {
  const form = await openBooks(page, []);
  const lost = await loseServerActionReplies(page, ENTRIES_PATH);
  await submitTwoLineEntry(form, entry);
  await expect(form.getByRole('alert')).toContainText(UNAVAILABLE);
  lost.release();
  return form;
}

async function submitAgain(page: Page, form: Locator): Promise<Locator> {
  await submit(form);
  return expectQuestion(page);
}

test.describe('after a save whose reply was lost', () => {
  test('asks on submitting again, showing the saved Entry, which the Entries list already holds', async ({ page }) => {
    const entry = anEntry();
    const form = await loseTheReply(page, entry);

    const question = await submitAgain(page, form);

    await expectSavedShown(question, entry);
    await expect(listedEntry(page, entry.memo)).toHaveCount(1);
    await expectInputKept(form, entry);
  });

  test('leaves exactly one Entry after Cancel, listed without a reload', async ({ page }) => {
    const entry = anEntry();
    const form = await loseTheReply(page, entry);
    const question = await submitAgain(page, form);

    await cancelButton(question).click();

    await expect(question).toBeHidden();
    await expect(listedEntry(page, entry.memo)).toHaveCount(1);
    await reloadDiscardingInput(page);
    await expect(listedEntry(page, entry.memo)).toHaveCount(1);
  });

  test('leaves two Entries after Add again, after a reload too', async ({ page }) => {
    const entry = anEntry();
    const form = await loseTheReply(page, entry);
    const question = await submitAgain(page, form);

    await addAgainButton(question).click();

    await expect(question).toBeHidden();
    await expect(listedEntry(page, entry.memo)).toHaveCount(2);
    await reloadDiscardingInput(page);
    await expect(listedEntry(page, entry.memo)).toHaveCount(2);
  });
});

test.describe('entering the latest Entry again', () => {
  test('asks in Two-line mode after a successful save, without showing a refusal', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, []);
    await submitTwoLineEntry(form, entry);
    await expectListedTimes(page, entry, 1);

    const question = await submitRepeat(page, form, entry);

    await expectSavedShown(question, entry);
    await expect(form.getByRole('alert')).toHaveCount(0);
    await reloadDiscardingInput(page);
    await expectListedTimes(page, entry, 1);
  });

  test('asks in Multi-line mode after a successful save', async ({ page }) => {
    const entry = asLines(anEntry());
    const form = await openBooks(page, [], 'Multi-line mode');
    await submitMultiLineEntry(form, entry);
    await expectListedTimes(page, entry, 1);

    await submitMultiLineEntry(form, entry);

    await expectQuestion(page);
    await reloadDiscardingInput(page);
    await expectListedTimes(page, entry, 1);
  });

  test('asks when the form is filled from an Entry template', async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Bus');
    const memo = `Bus memo ${randomUUID()}`;
    const form = await openBooks(page, []);
    await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, memo, 'Transportation', 'Cash', '1400')]);
    await form.getByLabel('Date').fill(DAY);
    await fillFormFrom(page, title);
    await addEntryButton(form).click();
    await expectListedTimes(page, { memo }, 1);

    await fillFormFrom(page, title);
    await addEntryButton(form).click();

    await expectQuestion(page);
    await reloadDiscardingInput(page);
    await expectListedTimes(page, { memo }, 1);
  });

  mcpTest('asks when the latest Entry was posted through MCP', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const entry = anEntry();
    await postEntry(request, token, { entryDate: DAY, title: entry.title ?? '', memo: entry.memo, lines });
    const form = await openEntryForm(page, 'Two-line mode');

    await submitRepeat(page, form, entry);

    await reloadDiscardingInput(page);
    await expectListedTimes(page, entry, 1);
  });

  test('asks when the new Entry matches the latest one as corrected', async ({ page }) => {
    const entry = anEntry();
    const corrected: TwoLineEntry = { ...entry, memo: `Corrected ${randomUUID()}` };
    const form = await openBooks(page, [entry]);
    await editMemo(page, entry.memo, corrected.memo);

    const question = await submitRepeat(page, form, corrected);

    await expectSavedShown(question, corrected);
    await reloadDiscardingInput(page);
    await expectListedTimes(page, corrected, 1);
  });

  test('asks again for a third Entry alike after Add again posted the second', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);
    const second = await submitRepeat(page, form, entry);
    await addAgainButton(second).click();
    await expect(second).toBeHidden();
    await expectListedTimes(page, entry, 2);

    await submitRepeat(page, form, entry);

    await reloadDiscardingInput(page);
    await expectListedTimes(page, entry, 2);
  });
});

const creditListedFirst = (entry: TwoLineEntry): MultiLineEntry => ({
  ...asLines(entry),
  lines: [...asLines(entry).lines].reverse(),
});

type Difference = {
  readonly what: string;
  readonly saved?: (entry: TwoLineEntry) => MultiLineEntry;
  readonly change: (entry: TwoLineEntry) => TwoLineEntry;
};

const DIFFERENCES: readonly Difference[] = [
  { what: 'the day', change: (entry) => ({ ...entry, day: OTHER_DAY }) },
  { what: 'the Title', change: (entry) => ({ ...entry, title: uniqueTitle('Dinner') }) },
  { what: 'the memo', change: (entry) => ({ ...entry, memo: `${entry.memo} other` }) },
  { what: 'an Account', change: (entry) => ({ ...entry, creditAccount: 'Bank deposits' }) },
  {
    what: 'the Side of each line',
    saved: creditListedFirst,
    change: (entry) => ({ ...entry, debitAccount: entry.creditAccount, creditAccount: entry.debitAccount }),
  },
  { what: 'the amount', change: (entry) => ({ ...entry, amount: '12600' }) },
];

async function expectPostedWithoutQuestion(
  page: Page,
  entry: { readonly memo: string },
  times: number,
): Promise<void> {
  await expectListedTimes(page, entry, times);
  await expect(repeatedEntryDialog(page)).toHaveCount(0);
}

test.describe('posts without asking', () => {
  for (const { what, saved, change } of DIFFERENCES) {
    test(`when only ${what} differs from the latest Entry`, async ({ page }) => {
      const entry = anEntry();
      const form = await openBooks(page, [saved?.(entry) ?? entry]);

      await submitTwoLineEntry(form, change(entry));

      await expectPostedWithoutQuestion(page, entry, 2);
    });
  }

  test('when another Entry was posted in between', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry, anEntry()]);

    await submitTwoLineEntry(form, entry);

    await expectPostedWithoutQuestion(page, entry, 2);
  });

  test('when the last Entry was deleted', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [anEntry(), entry]);
    await deleteListed(listedEntry(page, entry.memo));
    await expectListedTimes(page, entry, 0);

    await submitTwoLineEntry(form, entry);

    await expectPostedWithoutQuestion(page, entry, 1);
  });

  test('when the same Entry is another User\'s latest', async ({ page, browser }) => {
    const entry = anEntry();
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signIn(otherPage, { accountsStartOn: BOOKS_OPEN });
    await postEntries(otherPage, [entry]);
    await other.close();
    const form = await openBooks(page, []);

    await submitTwoLineEntry(form, entry);

    await expectPostedWithoutQuestion(page, entry, 1);
  });
});

test('shows the usual refusal and no question for an invalid Entry', async ({ page }) => {
  const entry = anEntry();
  const form = await openBooks(page, [entry], 'Multi-line mode');

  await submitMultiLineEntry(form, asLines(entry, '12000'));

  await expect(form.getByRole('alert')).toContainText(UNBALANCED);
  await expect(repeatedEntryDialog(page)).toHaveCount(0);
  await expectListedTimes(page, entry, 1);
});

type Closer = {
  readonly name: string;
  readonly close: (page: Page, dialog: Locator) => Promise<void>;
};

const CLOSERS: readonly Closer[] = [
  { name: 'Cancel', close: (_page, dialog) => cancelButton(dialog).click() },
  { name: 'Escape', close: (page) => page.keyboard.press('Escape') },
  { name: 'a click on the scrim', close: (page) => clickScrim(page) },
];

test.describe('the question', () => {
  test('starts with focus on Cancel', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);

    const question = await submitRepeat(page, form, entry);

    await expect(cancelButton(question)).toBeFocused();
  });

  for (const { name, close } of CLOSERS) {
    test(`posts nothing, keeps every value and returns focus to the memo after ${name}`, async ({ page }) => {
      const entry = anEntry();
      const form = await openBooks(page, [entry]);
      const question = await submitBySubmitKeyInMemo(page, form, entry);

      await close(page, question);

      await expect(question).toBeHidden();
      await expectInputKept(form, entry);
      await expect(memoField(form)).toBeFocused();
      await expect(listedEntry(page, entry.memo)).toHaveCount(1);
      await reloadDiscardingInput(page);
      await expectListedTimes(page, entry, 1);
    });

    test(`returns focus to Add entry after ${name} when the form was submitted with it`, async ({ page }) => {
      const entry = anEntry();
      const form = await openBooks(page, [entry]);
      const question = await submitRepeat(page, form, entry);

      await close(page, question);

      await expect(question).toBeHidden();
      await expect(addEntryButton(form)).toBeFocused();
    });
  }

  test('leaves the input counting as unsaved after Cancel', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);
    const question = await submitRepeat(page, form, entry);
    await cancelButton(question).click();
    await expect(question).toBeHidden();

    await sidebar(page).getByRole('link', { name: 'Settings', exact: true }).click();

    await expect(discardDialog(page)).toBeVisible();
    await expect(page).not.toHaveURL(SETTINGS_URL);
  });

  test('disables both buttons while Add again is saving', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);
    const question = await submitRepeat(page, form, entry);
    const saving = await holdServerActions(page, ENTRIES_PATH);
    const buttons = question.getByRole('button');

    await addAgainButton(question).click();

    await expect(buttons).toHaveCount(2);
    for (const button of await buttons.all()) await expect(button).toBeDisabled();
    saving.release();
    await expect(question).toBeHidden();
    await expectListedTimes(page, entry, 2);
  });

  test('closes on a failed Add again, shows the usual message in the form and keeps every value', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);
    const question = await submitRepeat(page, form, entry);
    const failing = await abortServerActions(page, ENTRIES_PATH);

    await addAgainButton(question).click();

    await expect(question).toBeHidden();
    await expect(form.getByRole('alert')).toContainText(UNAVAILABLE);
    await expectInputKept(form, entry);
    failing.release();
    await reloadDiscardingInput(page);
    await expectListedTimes(page, entry, 1);
  });

  test('leaves the form cleared with its day kept after a successful Add again', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);
    const question = await submitRepeat(page, form, entry);

    await addAgainButton(question).click();

    await expect(question).toBeHidden();
    await expectListedTimes(page, entry, 2);
    await expect(form.getByLabel('Date')).toHaveValue(shownDay(DAY));
    await expectFormEmpty(form);
    await expectTwoLineFilled(form, { debit: undefined, credit: undefined, amount: '' });
  });
});

test.describe('the question at 390px', () => {
  test.use({ viewport: PHONE });

  test('fits the screen', async ({ page }) => {
    const entry = anEntry();
    const form = await openBooks(page, [entry]);

    await submitTwoLineEntryOnPhone(form, entry);

    const question = await expectQuestion(page);
    await expectWithinPhone(page, question);
    await expectWithinPhone(page, cancelButton(question));
    await expectWithinPhone(page, addAgainButton(question));
  });
});

type Wording = {
  readonly form: string;
  readonly date: string;
  readonly entryTitle: string;
  readonly memo: string;
  readonly debitAccount: string;
  readonly creditAccount: string;
  readonly amount: string;
  readonly submit: string;
  readonly question: string;
  readonly message: string;
  readonly cancel: string;
  readonly addAgain: string;
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    form: 'New entry',
    date: 'Date',
    entryTitle: 'Description',
    memo: 'Memo',
    debitAccount: 'Debit account',
    creditAccount: 'Credit account',
    amount: 'Amount',
    submit: 'Add entry',
    question: 'Add the same entry again?',
    message: 'An identical entry is already saved as your most recent entry.',
    cancel: 'Cancel',
    addAgain: 'Add again',
  },
  ko: {
    form: '\uC0C8 \uAC70\uB798',
    date: '\uB0A0\uC9DC',
    entryTitle: '\uB0B4\uC6A9',
    memo: '\uBA54\uBAA8',
    debitAccount: '\uCC28\uBCC0 \uACC4\uC815',
    creditAccount: '\uB300\uBCC0 \uACC4\uC815',
    amount: '\uAE08\uC561',
    submit: '\uAC70\uB798 \uCD94\uAC00',
    question: '\uAC19\uC740 \uAC70\uB798\uB97C \uB2E4\uC2DC \uCD94\uAC00\uD560\uAE4C\uC694?',
    message: '\uAC00\uC7A5 \uCD5C\uADFC\uC5D0 \uC800\uC7A5\uB41C \uAC70\uB798\uC640 \uB0B4\uC6A9\uC774 \uAC19\uC2B5\uB2C8\uB2E4.',
    cancel: '\uCDE8\uC18C',
    addAgain: '\uB2E4\uC2DC \uCD94\uAC00',
  },
  ja: {
    form: '\u4ED5\u8A33\u5165\u529B',
    date: '\u65E5\u4ED8',
    entryTitle: '\u6458\u8981',
    memo: '\u30E1\u30E2',
    debitAccount: '\u501F\u65B9\u306E\u52D8\u5B9A\u79D1\u76EE',
    creditAccount: '\u8CB8\u65B9\u306E\u52D8\u5B9A\u79D1\u76EE',
    amount: '\u91D1\u984D',
    submit: '\u4ED5\u8A33\u3092\u8FFD\u52A0',
    question: '\u540C\u3058\u4ED5\u8A33\u3092\u3082\u3046\u4E00\u5EA6\u8FFD\u52A0\u3057\u307E\u3059\u304B\uFF1F',
    message: '\u76F4\u8FD1\u306B\u4FDD\u5B58\u3055\u308C\u305F\u4ED5\u8A33\u3068\u540C\u3058\u5185\u5BB9\u3067\u3059\u3002',
    cancel: '\u30AD\u30E3\u30F3\u30BB\u30EB',
    addAgain: '\u3082\u3046\u4E00\u5EA6\u8FFD\u52A0',
  },
};

for (const language of ['en', 'ko', 'ja'] as const) {
  const wording = WORDING[language];

  test(`gives its title, message and buttons in ${language}`, async ({ page }) => {
    const entry = anEntry();
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [entry]);
    await setEntryFormMode(page, 'Two-line mode');
    await chooseLanguageAtSettings(page, language);
    await page.goto(ENTRIES_PATH);
    const form = page.getByRole('form', { name: wording.form, exact: true });
    await expectFormTakesInput(form);
    const field = (label: string): Locator => form.getByLabel(label, { exact: true });
    const account = (side: string, name: string): Locator =>
      form.getByRole('radiogroup', { name: side, exact: true }).getByRole('radio', { name, exact: true }).first();

    await field(wording.date).fill(entry.day);
    await titleField(form, wording.entryTitle).fill(entry.title ?? '');
    await field(wording.memo).fill(entry.memo);
    await account(wording.debitAccount, 'Food').check();
    await account(wording.creditAccount, 'Cash').check();
    await field(wording.amount).fill(AMOUNT);
    await form.getByRole('button', { name: wording.submit, exact: true }).click();

    const question = page.getByRole('dialog', { name: wording.question, exact: true });
    await expect(question).toBeVisible();
    await expect(question.getByText(wording.message, { exact: true })).toBeVisible();
    await expect(question.getByRole('button', { name: wording.cancel, exact: true })).toBeVisible();
    await expect(question.getByRole('button', { name: wording.addAgain, exact: true })).toBeVisible();
  });
}
