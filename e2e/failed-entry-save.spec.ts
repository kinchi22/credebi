import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import {
  addLine,
  AMOUNT,
  dateField,
  DAY,
  entryForm,
  fillHeading,
  fillTwoLineEntry,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  submit,
  titleField,
  twoLine,
  type TwoLineEntry,
  ADD_ENTRY_NAME,
} from './entries';
import {
  addDialog,
  addEntryButton,
  addTemplateButton,
  closeList,
  expectLinesFilled,
  expectListedInOrder,
  expectTwoLineFilled,
  fillTemplate,
  memoField,
  openList,
  reopenList,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { abortServerActions, ENTRIES_PATH, failedServerAction, type ServerActionInterception } from './routes';
import { signIn } from './session';
import { type EntryFormMode } from './settings';

const ENTRY_FAILED = 'The entry could not be saved just now. Try again.';

const TEMPLATE_FAILED = 'The frequent entry could not be saved just now. Try again.';

const DESCRIPTION = 'Typed before the save';

type Saving = {
  readonly scope: Locator;
  readonly button: typeof ADD_ENTRY_NAME | 'Save';
  readonly message: string;
  readonly expectKept: () => Promise<void>;
};

async function expectFailed(page: Page, saving: Saving, trigger: () => Promise<void>): Promise<void> {
  const failed = failedServerAction(page);
  await trigger();
  await failed;
  await expect(saving.scope.getByRole('button', { name: saving.button, exact: true })).toBeEnabled();
  await expect(saving.scope.getByRole('alert')).toHaveText(saving.message);
  await expect(saving.scope).toBeVisible();
  await saving.expectKept();
}

async function failTwiceFromMemo(page: Page, saving: Saving): Promise<ServerActionInterception> {
  const network = await abortServerActions(page, ENTRIES_PATH);
  const memo = memoField(saving.scope);
  await memo.focus();
  for (let failure = 0; failure < 2; failure += 1) {
    await expectFailed(page, saving, () => page.keyboard.press('Enter'));
    await expect(memo).toBeFocused();
  }
  return network;
}

async function openBooks(page: Page, mode: EntryFormMode): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  return openEntryForm(page, mode);
}

const enteredEntry = (memo: string): TwoLineEntry => ({
  day: DAY,
  title: DESCRIPTION,
  memo,
  debitAccount: 'Food',
  creditAccount: 'Cash',
  amount: AMOUNT,
});

async function expectHeadingKept(form: Locator, memo: string): Promise<void> {
  await expect(dateField(form)).toHaveValue(shownDay(DAY));
  await expect(titleField(form)).toHaveValue(DESCRIPTION);
  await expect(memoField(form)).toHaveValue(memo);
}

async function expectTwoLineKept(form: Locator, memo: string): Promise<void> {
  await expectHeadingKept(form, memo);
  await expectTwoLineFilled(form, { debit: 'Food', credit: 'Cash', amount: AMOUNT });
}

async function expectSavedOnce(page: Page, memo: string): Promise<void> {
  await expect(listedEntry(page, memo)).toHaveCount(1);
  await page.reload();
  await expect(listedEntry(page, memo)).toHaveCount(1);
}

type NewEntry = {
  readonly mode: EntryFormMode;
  readonly fill: (form: Locator, memo: string) => Promise<void>;
  readonly expectKept: (form: Locator, memo: string) => Promise<void>;
};

const NEW_ENTRIES: readonly NewEntry[] = [
  {
    mode: 'Two-line mode',
    fill: (form, memo) => fillTwoLineEntry(form, enteredEntry(memo)),
    expectKept: expectTwoLineKept,
  },
  {
    mode: 'Multi-line mode',
    fill: async (form, memo) => {
      await fillHeading(form, { day: DAY, title: DESCRIPTION, memo });
      await addLine(form, { side: 'Debit', account: 'Food', amount: AMOUNT });
      await addLine(form, { side: 'Credit', account: 'Cash', amount: AMOUNT });
    },
    expectKept: async (form, memo) => {
      await expectHeadingKept(form, memo);
      await expectLinesFilled(form, [
        { side: 'Debit', account: 'Food', amount: AMOUNT },
        { side: 'Credit', account: 'Cash', amount: AMOUNT },
      ]);
    },
  },
];

for (const { mode, fill, expectKept } of NEW_ENTRIES) {
  test(`keeps the input and focus on Memo each time adding an Entry in ${mode} fails on the network, and adds it once after`, async ({ page }) => {
    test.slow();
    const form = await openBooks(page, mode);
    const memo = memoOf('Unsent');
    await fill(form, memo);

    const network = await failTwiceFromMemo(page, {
      scope: form,
      button: ADD_ENTRY_NAME,
      message: ENTRY_FAILED,
      expectKept: () => expectKept(form, memo),
    });
    network.release();
    await page.keyboard.press('Enter');

    await expect(memoField(form)).toHaveValue('');
    await expectSavedOnce(page, memo);
  });
}

test('returns focus to the button that was pressed when adding an Entry fails on the network', async ({ page }) => {
  const form = await openBooks(page, 'Two-line mode');
  const memo = memoOf('Pressed');
  await fillTwoLineEntry(form, enteredEntry(memo));
  await abortServerActions(page, ENTRIES_PATH);

  await expectFailed(
    page,
    {
      scope: form,
      button: ADD_ENTRY_NAME,
      message: ENTRY_FAILED,
      expectKept: () => expectTwoLineKept(form, memo),
    },
    () => submit(form),
  );

  await expect(addEntryButton(form)).toBeFocused();
});

test('keeps Edit entry open with its input and focus on Memo each time saving fails on the network, and saves it once after', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const memo = memoOf('Before');
  await postEntries(page, [twoLine({ day: DAY, memo })]);
  await openEntryForm(page, 'Two-line mode');
  const dialog = await openEditEntry(listedEntry(page, memo));
  const edited = `${memo} edited`;
  await titleField(dialog).fill(DESCRIPTION);
  await memoField(dialog).fill(edited);

  const network = await failTwiceFromMemo(page, {
    scope: dialog,
    button: 'Save',
    message: ENTRY_FAILED,
    expectKept: () => expectTwoLineKept(dialog, edited),
  });
  network.release();
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(entryForm(page)).toBeVisible();
  await expectSavedOnce(page, edited);
  await expect(listedEntry(page, memo)).toHaveCount(1);
});

test('keeps Add frequent entry open with its input and focus on Memo each time saving fails on the network, and saves it once after', async ({ page }) => {
  test.slow();
  await openBooks(page, 'Two-line mode');
  const title = uniqueTitle('Lunch');
  const memo = memoOf('Unsent template');
  await addTemplateButton(await reopenList(page)).click();
  const dialog = addDialog(page);
  await fillTemplate(dialog, twoLineTemplate(title, memo, 'Food', 'Cash', AMOUNT), 'Two-line mode');

  const network = await failTwiceFromMemo(page, {
    scope: dialog,
    button: 'Save',
    message: TEMPLATE_FAILED,
    expectKept: async () => {
      await expect(titleField(dialog)).toHaveValue(title);
      await expect(memoField(dialog)).toHaveValue(memo);
      await expectTwoLineFilled(dialog, { debit: 'Food', credit: 'Cash', amount: AMOUNT });
    },
  });
  network.release();
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await closeList(page);
  await expectListedInOrder(await openList(page), [title]);
  await page.reload();
  await expectListedInOrder(await openList(page), [title]);
});
