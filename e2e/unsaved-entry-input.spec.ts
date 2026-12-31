import { expect, test, type BrowserContext, type Locator, type Page, type Request } from '@playwright/test';
import { accountLineLink } from './account-type-cues';
import {
  addOldWallet,
  dayInBrowser,
  BOOKS_OPEN,
  OLD_WALLET,
  WALLET_ENDED,
  WALLET_IN_USE,
  WALLET_STILL_IN_USE,
} from './accounts';
import {
  clickScrim,
  closeDialog,
  discardButton,
  BOTH_EXISTING_PHRASE,
  BOTH_NEW_PHRASE,
  CHANGED_ENTRY_PHRASE,
  CHANGED_TEMPLATE_PHRASE,
  discardDialog,
  expectMessageAlone,
  expectOneMessage,
  keepEditing,
  keepEditingButton,
  NEW_ENTRY_PHRASE,
  NEW_TEMPLATE_PHRASE,
  SEVERAL_PHRASE,
  DISCARD_NAME,
  DISCARD_TITLES,
  KEEP_EDITING_NAME,
} from './dialog';
import {
  accountChoice,
  accountTick,
  addLine,
  dateField,
  DAY,
  ENTRY_NOT_ADDED_PHRASE,
  ENTRY_NOT_SAVED_PHRASE,
  ENTRY_FORM_NAMES,
  entryForm,
  fillHeading,
  findAnAccount,
  lineAmount,
  lineGroup,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  pressEntryMenuItem,
  submit,
  submitMultiLineEntry,
  submitTwoLineEntry,
  TITLE_MAX,
  titleField,
  twoLine,
  type TwoLineEntry,
  UNBALANCED_PHRASE,
  ADD_ENTRY_NAME,
  AMOUNT_NAME,
  ENTRY_MENU_NAMES,
  TITLE_NAME,
  SAVE_NAME,
} from './entries';
import {
  addDialog,
  addTemplateButton,
  EDIT_DIALOG_NAME,
  editTemplateDialog,
  memoField,
  reopenList,
  pressRowMenu,
  saveAsDialog,
  SAVE_AS_FREQUENT_ENTRY,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
  ADD_DIALOG_NAME,
  ADD_TEMPLATE_NAME,
  LIST_NAME,
  EDIT_ROW_NAME,
} from './entry-templates';
import { shownDay } from './day-input';
import {
  helpTipButton,
  helpTipName,
  ACTIVE_PERIOD_EXPLANATION,
  DAY_NEXT_STEP,
  expectExplains,
  MULTI_LINE_NEXT_STEP,
  NOT_ACTIVE_ON_THIS_DAY,
  notActiveExplanationIn,
  openHelpTip,
  PERIOD_NEXT_STEP,
  settingsLink,
  TWO_LINE_NEXT_STEP,
} from './help-tip';
import { removeButton } from './amount-clear';
import { expectFormTakesInput } from './loading-indicator';
import { WORDING as RECURRING_WORDING } from './recurring-wording';
import { CATALOGUE, chooseLanguageAtSettings, documentLanguage, sidebarSettingsLink, type Language } from './language';
import {
  ENTRIES_PATH,
  ENTRIES_URL,
  ENTRY_SEARCH_PATH,
  holdServerActions,
  SETTINGS_PATH,
  SETTINGS_URL,
  UUID_V7,
} from './routes';
import { hasSession, signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { warningsRaisedBy, type Closing } from './leaving';
import { menu, settingsLinkInSidebar, sidebar, sidebarItem } from './sidebar';
import { PHONE } from './viewport';

test.use({ trace: 'retain-on-first-failure' });

const WALLET = 'Old wallet';

const NO_ACTIVE_ACCOUNT_LINK = 'Change when your accounts are active in Settings';

const TYPED_MEMO = 'Half written';

async function openBooks(
  page: Page,
  mode: EntryFormMode = 'Multi-line mode',
): Promise<{ readonly form: Locator; readonly seed: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addOldWallet(page);
  const seed = memoOf('Seed');
  await postEntries(page, [twoLine({ day: DAY, memo: seed })]);
  const form = await openEntryForm(page, mode);
  await expect(listedEntry(page, seed)).toHaveCount(1);
  return { form, seed };
}

const entriesLinkInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('link', { name: 'Entries', exact: true }));

const signOutInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('button', { name: CATALOGUE.en.signOut, exact: true }));

const accountLink = (page: Page, seed: string): Locator =>
  accountLineLink(listedEntry(page, seed), 'Food', 'Debit');

async function expectEntrySearchByAccount(page: Page): Promise<void> {
  await expect(page).toHaveURL(
    (url) => url.pathname === ENTRY_SEARCH_PATH && UUID_V7.test(url.searchParams.get('account') ?? ''),
  );
}

async function expectSignedOut(page: Page): Promise<void> {
  await expect(page).not.toHaveURL(ENTRIES_URL);
  await expect.poll(() => hasSession(page)).toBe(false);
}

type Leaver = {
  readonly name: string;
  readonly input: (form: Locator) => Promise<void>;
  readonly control: (page: Page, form: Locator, seed: string) => Promise<Locator>;
  readonly arrive: (page: Page) => Promise<void>;
  readonly keptInput: (form: Locator) => Promise<void>;
};

async function typeMemo(form: Locator): Promise<void> {
  await memoField(form).fill(TYPED_MEMO);
}

async function expectMemoKept(form: Locator): Promise<void> {
  await expect(memoField(form)).toHaveValue(TYPED_MEMO);
}

const WALLET_LINE_AMOUNT = '500';

async function typeWalletLine(form: Locator): Promise<void> {
  await typeMemo(form);
  await dateField(form).fill(WALLET_IN_USE);
  await addLine(form, { side: 'Debit', account: OLD_WALLET, amount: WALLET_LINE_AMOUNT });
  await dateField(form).fill(WALLET_ENDED);
}

async function expectWalletLineKept(form: Locator): Promise<void> {
  await expectMemoKept(form);
  await expect(dateField(form)).toHaveValue(shownDay(WALLET_ENDED));
  await expect(lineGroup(form, 'Debit', OLD_WALLET)).toBeVisible();
  await expect(lineAmount(form, 'Debit', OLD_WALLET)).toHaveValue(WALLET_LINE_AMOUNT);
}

const notActiveFacts = (ownNextStep: RegExp): readonly (string | RegExp)[] => [
  ACTIVE_PERIOD_EXPLANATION,
  DAY_NEXT_STEP,
  ownNextStep,
  PERIOD_NEXT_STEP,
];

async function settingsLinkBehindNotActiveTip(scope: Locator, nextStep: RegExp): Promise<Locator> {
  const tip = helpTipButton(scope, NOT_ACTIVE_ON_THIS_DAY);
  const explanation = await openHelpTip(tip, notActiveExplanationIn(scope, WALLET));
  await expectExplains(explanation, ...notActiveFacts(nextStep));
  return settingsLink(explanation);
}

const settingsLinkInForm = (form: Locator): Promise<Locator> =>
  settingsLinkBehindNotActiveTip(lineGroup(form, 'Debit', OLD_WALLET), MULTI_LINE_NEXT_STEP);

const SIDEBAR_LINK: Leaver = {
  name: 'a Sidebar link',
  input: typeMemo,
  control: (page) => settingsLinkInSidebar(page),
  arrive: async (page) => {
    await expect(page).toHaveURL(SETTINGS_URL);
  },
  keptInput: expectMemoKept,
};

const ACCOUNT_LINK: Leaver = {
  name: 'an Account link in the Entries list',
  input: typeMemo,
  control: (page, _form, seed) => Promise.resolve(accountLink(page, seed)),
  arrive: expectEntrySearchByAccount,
  keptInput: expectMemoKept,
};

const SETTINGS_LINK: Leaver = {
  name: 'a Settings link inside the form',
  input: typeWalletLine,
  control: (_page, form) => settingsLinkInForm(form),
  arrive: async (page) => {
    await expect(page).toHaveURL(SETTINGS_URL);
  },
  keptInput: expectWalletLineKept,
};

const SIGN_OUT: Leaver = {
  name: 'Sign out',
  input: typeMemo,
  control: (page) => signOutInSidebar(page),
  arrive: expectSignedOut,
  keptInput: expectMemoKept,
};

type Closer = {
  readonly name: string;
  readonly close: (page: Page) => Promise<void>;
};

const KEEP_EDITING: Closer = {
  name: KEEP_EDITING_NAME,
  close: async (page) => {
    await keepEditingButton(page).click();
  },
};

const CLOSERS: readonly Closer[] = [
  KEEP_EDITING,
  {
    name: 'Escape',
    close: async (page) => {
      await page.keyboard.press('Escape');
    },
  },
  {
    name: 'a click on the scrim',
    close: clickScrim,
  },
];

async function leaveWithInput(
  page: Page,
  leaver: Leaver,
  form: Locator,
  seed: string,
): Promise<Locator> {
  await leaver.input(form);
  const control = await leaver.control(page, form, seed);
  await control.click();
  await expect(discardDialog(page)).toBeVisible();
  return control;
}

async function expectStaysAfter(page: Page, leaver: Leaver, form: Locator, control: Locator, closer: Closer): Promise<void> {
  await closer.close(page);

  await expect(discardDialog(page)).toBeHidden();
  await expect(page).toHaveURL(ENTRIES_URL);
  await leaver.keptInput(form);
  await expect(control).toBeFocused();
  expect(await hasSession(page)).toBe(true);
}

const CLOSERS_AT: ReadonlyMap<Leaver, readonly Closer[]> = new Map([
  [SIDEBAR_LINK, CLOSERS],
  [ACCOUNT_LINK, [KEEP_EDITING]],
  [SETTINGS_LINK, CLOSERS],
  [SIGN_OUT, [KEEP_EDITING]],
]);

for (const [leaver, closers] of CLOSERS_AT) {
  test.describe(`leaving by ${leaver.name} with unsaved input`, () => {
    test('opens Discard unsaved changes? naming the new entry without leaving the Entries page, and goes on to where the User was going when Discard is chosen', async ({ page }) => {
      const { form, seed } = await openBooks(page);

      await leaveWithInput(page, leaver, form, seed);

      const dialog = discardDialog(page);
      await expectMessageAlone(dialog, NEW_ENTRY_PHRASE, [CHANGED_ENTRY_PHRASE]);
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(page).toHaveURL(ENTRIES_URL);
      expect(await hasSession(page)).toBe(true);

      await discardButton(page).click();

      await leaver.arrive(page);
      await expect(discardDialog(page)).toHaveCount(0);
    });

    test(`stays on the page with every input kept and focus back on the control after ${closers.map((closer) => closer.name).join(', ')}`, async ({ page }) => {
      test.slow();
      const { form, seed } = await openBooks(page);
      const control = await leaveWithInput(page, leaver, form, seed);

      for (const [index, closer] of closers.entries()) {
        if (index > 0) {
          await control.click();
          await expect(discardDialog(page)).toBeVisible();
        }
        await expectStaysAfter(page, leaver, form, control, closer);
      }
    });
  });
}

test.describe('leaving from the Sidebar drawer at 390px with unsaved input', () => {
  test.use({ viewport: PHONE });

  const DRAWER_LEAVERS: readonly Leaver[] = [SIDEBAR_LINK, SIGN_OUT];

  for (const leaver of DRAWER_LEAVERS) {
    test(`closes the drawer behind the question after ${leaver.name}, and goes on when Discard is chosen`, async ({ page }) => {
      const { form, seed } = await openBooks(page);

      await leaveWithInput(page, leaver, form, seed);

      await expect(sidebar(page)).toBeHidden();
      await expect(page).toHaveURL(ENTRIES_URL);
      await expect(discardDialog(page)).toContainText(NEW_ENTRY_PHRASE);

      await discardButton(page).click();

      await leaver.arrive(page);
    });

    test(`keeps every input and puts focus on the menu button after Keep editing for ${leaver.name} from the drawer`, async ({ page }) => {
      const { form, seed } = await openBooks(page);
      await leaveWithInput(page, leaver, form, seed);

      await KEEP_EDITING.close(page);

      await expect(discardDialog(page)).toBeHidden();
      await expect(page).toHaveURL(ENTRIES_URL);
      await expect(sidebar(page)).toBeHidden();
      await expect(menu(page)).toBeFocused();
      await leaver.keptInput(form);
      expect(await hasSession(page)).toBe(true);
    });
  }
});

type FreshState = {
  readonly name: string;
  readonly reach: (page: Page, form: Locator) => Promise<void>;
};

const FRESH_STATES: readonly FreshState[] = [
  {
    name: 'an untouched form',
    reach: () => Promise.resolve(),
  },
  {
    name: 'a form whose input was put back to its fresh state',
    reach: async (_page, form) => {
      const fresh = await dateField(form).inputValue();
      await memoField(form).fill(TYPED_MEMO);
      await titleField(form).fill('Lunch');
      await dateField(form).fill('20200101');
      await accountTick(form, 'Debit', 'Food').check();
      await memoField(form).fill('');
      await titleField(form).fill('');
      await dateField(form).fill(fresh);
      await accountTick(form, 'Debit', 'Food').uncheck();
      await expect(dateField(form)).toHaveValue(fresh);
    },
  },
  {
    name: 'a form whose Entry was just added',
    reach: async (page, form) => {
      const memo = memoOf('Just added');
      await submitMultiLineEntry(form, {
        day: WALLET_IN_USE,
        memo,
        lines: [
          { side: 'Debit', account: 'Food', amount: '12500' },
          { side: 'Credit', account: 'Cash', amount: '12500' },
        ],
      });
      await expect(listedEntry(page, memo)).toHaveCount(1);
      await expect(memoField(form)).toHaveValue('');
      await expect(dateField(form)).toHaveValue(shownDay(WALLET_IN_USE));
    },
  },
];

const UNTOUCHED_ONLY = FRESH_STATES.slice(0, 1);

const FRESH_STATES_AT: ReadonlyMap<Leaver, readonly FreshState[]> = new Map([
  [SIDEBAR_LINK, FRESH_STATES],
  [ACCOUNT_LINK, UNTOUCHED_ONLY],
  [SIGN_OUT, UNTOUCHED_ONLY],
]);

for (const [leaver, states] of FRESH_STATES_AT) {
  for (const state of states) {
    test(`goes ahead without asking by ${leaver.name} from ${state.name}`, async ({ page }) => {
      const { form, seed } = await openBooks(page);
      await state.reach(page, form);

      await (await leaver.control(page, form, seed)).click();

      await leaver.arrive(page);
      await expect(discardDialog(page)).toHaveCount(0);
    });
  }
}

async function openFormWithNoActiveAccount(page: Page): Promise<Locator> {
  await signIn(page, { accountsStartOn: await dayInBrowser(page, 30) });
  const form = entryForm(page);
  await expectFormTakesInput(form);
  await expect(page.getByRole('link', { name: NO_ACTIVE_ACCOUNT_LINK, exact: true })).toBeVisible();
  return form;
}

test.describe('the Settings link the form offers when no Account is active', () => {
  test('goes ahead without asking from an untouched form', async ({ page }) => {
    await openFormWithNoActiveAccount(page);

    await page.getByRole('link', { name: NO_ACTIVE_ACCOUNT_LINK, exact: true }).click();

    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(discardDialog(page)).toHaveCount(0);
  });

  test('asks once the form holds input', async ({ page }) => {
    const form = await openFormWithNoActiveAccount(page);
    await typeMemo(form);

    await page.getByRole('link', { name: NO_ACTIVE_ACCOUNT_LINK, exact: true }).click();

    await expect(discardDialog(page)).toContainText(NEW_ENTRY_PHRASE);
    await expect(page).toHaveURL(ENTRIES_URL);
  });
});

type Input = {
  readonly name: string;
  readonly mode: EntryFormMode;
  readonly type: (page: Page, form: Locator) => Promise<void>;
};

const UNSAVED_INPUTS: readonly Input[] = [
  {
    name: 'a changed date',
    mode: 'Two-line mode',
    type: async (page, form) => {
      await dateField(form).fill(await dayInBrowser(page, -3));
    },
  },
  {
    name: 'a half-typed date',
    mode: 'Two-line mode',
    type: async (_page, form) => {
      await dateField(form).fill('202');
    },
  },
  {
    name: 'a Description',
    mode: 'Two-line mode',
    type: async (_page, form) => {
      await titleField(form).fill('Lunch');
    },
  },
  {
    name: 'a Memo',
    mode: 'Two-line mode',
    type: async (_page, form) => {
      await memoField(form).fill(TYPED_MEMO);
    },
  },
  {
    name: 'a chosen Account',
    mode: 'Two-line mode',
    type: async (_page, form) => {
      await accountChoice(form, 'Debit', 'Food').check();
    },
  },
  {
    name: 'an amount',
    mode: 'Two-line mode',
    type: async (_page, form) => {
      await form.getByLabel(AMOUNT_NAME).fill('500');
    },
  },
  {
    name: 'an added line in Multi-line mode',
    mode: 'Multi-line mode',
    type: async (_page, form) => {
      await accountTick(form, 'Debit', 'Food').check();
    },
  },
];

for (const input of UNSAVED_INPUTS) {
  test(`counts ${input.name} alone as unsaved input`, async ({ page }) => {
    const { form } = await openBooks(page, input.mode);
    await input.type(page, form);

    await (await settingsLinkInSidebar(page)).click();

    await expect(discardDialog(page)).toBeVisible();
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_PHRASE);
    await expect(page).toHaveURL(ENTRIES_URL);
  });
}

test('does not count the day the form filled in itself as unsaved input', async ({ page }) => {
  const { form } = await openBooks(page);
  await expect(dateField(form)).toHaveValue(shownDay(await dayInBrowser(page)));

  await (await settingsLinkInSidebar(page)).click();

  await expect(page).toHaveURL(SETTINGS_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});

test('does not count the day kept from the last added Entry as unsaved input', async ({ page }) => {
  const { form } = await openBooks(page);
  const memo = memoOf('Kept day');
  await submitMultiLineEntry(form, {
    day: WALLET_IN_USE,
    memo,
    lines: [
      { side: 'Debit', account: 'Food', amount: '700' },
      { side: 'Credit', account: 'Cash', amount: '700' },
    ],
  });
  await expect(listedEntry(page, memo)).toHaveCount(1);
  await expect(dateField(form)).toHaveValue(shownDay(WALLET_IN_USE));
  await expect(memoField(form)).toHaveValue('');

  await (await settingsLinkInSidebar(page)).click();

  await expect(page).toHaveURL(SETTINGS_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});

test('does not count text typed in the Account picker search as unsaved input', async ({ page }) => {
  await openBooks(page);
  const search = findAnAccount(page.getByRole('main'));
  await search.fill('ar');
  await expect(search).toHaveValue('ar');

  await (await settingsLinkInSidebar(page)).click();

  await expect(page).toHaveURL(SETTINGS_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});

const documentRequestTo = (context: BrowserContext, path: string): Promise<Request> =>
  context.waitForEvent(
    'request',
    (request) => request.isNavigationRequest() && new URL(request.url()).pathname === path,
  );

test.describe('a link that does not leave the page', () => {
  test('opens a Sidebar link in a new tab without asking and keeps the input', async ({ page, context }) => {
    const { form } = await openBooks(page);
    await typeMemo(form);
    const link = await settingsLinkInSidebar(page);

    const opened = documentRequestTo(context, SETTINGS_PATH);
    await link.click({ modifiers: ['ControlOrMeta'] });
    await opened;

    await expect(discardDialog(page)).toHaveCount(0);
    await expect(page).toHaveURL(ENTRIES_URL);
    await expectMemoKept(form);
  });

  test('follows the Sidebar link to the Entries page itself without asking and keeps the input', async ({ page }) => {
    const { form } = await openBooks(page);
    await typeMemo(form);

    await (await entriesLinkInSidebar(page)).click();
    await (await settingsLinkInSidebar(page)).click();

    await expect(discardDialog(page)).toBeVisible();
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_PHRASE);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await keepEditingButton(page).click();
    await expect(page).toHaveURL(ENTRIES_URL);
    await expectMemoKept(form);
  });
});

const WALLET_ENTRY: TwoLineEntry = {
  day: WALLET_IN_USE,
  memo: '',
  debitAccount: 'Food',
  creditAccount: OLD_WALLET,
  amount: '12500',
};

const EDITED_MEMO = 'Edited memo';

async function openWalletEdit(
  page: Page,
  mode: EntryFormMode = 'Two-line mode',
): Promise<{ readonly form: Locator; readonly memo: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addOldWallet(page);
  const memo = memoOf('Wallet');
  await postEntries(page, [{ ...WALLET_ENTRY, memo }]);
  const form = await openEntryForm(page, mode);
  await expect(listedEntry(page, memo)).toHaveCount(1);
  return { form, memo };
}

async function changeWalletEdit(page: Page, memo: string): Promise<Locator> {
  const dialog = await openEditEntry(listedEntry(page, memo));
  await memoField(dialog).fill(`${memo} ${EDITED_MEMO}`);
  await dateField(dialog).fill(WALLET_ENDED);
  return dialog;
}

const settingsLinkInEdit = (dialog: Locator): Promise<Locator> => settingsLinkBehindNotActiveTip(dialog, TWO_LINE_NEXT_STEP);

test.describe('the Settings link inside Edit entry', () => {
  test('asks on the same rule with the existing entry message alone and does not leave', async ({ page }) => {
    const { memo } = await openWalletEdit(page);
    const dialog = await changeWalletEdit(page, memo);

    await (await settingsLinkInEdit(dialog)).click();

    await expect(discardDialog(page)).toBeVisible();
    await expectMessageAlone(discardDialog(page), CHANGED_ENTRY_PHRASE, [NEW_ENTRY_PHRASE]);
    await expect(page).toHaveURL(ENTRIES_URL);
  });

  test(`keeps the edit and puts focus back on the link after ${CLOSERS.map((closer) => closer.name).join(', ')}`, async ({ page }) => {
    test.slow();
    const { memo } = await openWalletEdit(page);
    const dialog = await changeWalletEdit(page, memo);
    const link = await settingsLinkInEdit(dialog);

    for (const closer of CLOSERS) {
      await link.click();
      await expect(discardDialog(page)).toBeVisible();

      await closer.close(page);

      await expect(discardDialog(page)).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(dateField(dialog)).toHaveValue(shownDay(WALLET_ENDED));
      await expect(memoField(dialog)).toHaveValue(`${memo} ${EDITED_MEMO}`);
      await expect(link).toBeFocused();
      await expect(page).toHaveURL(ENTRIES_URL);
    }
  });

  test('goes to Settings and leaves the Entry unchanged when Discard is chosen', async ({ page }) => {
    const { memo } = await openWalletEdit(page);
    const dialog = await changeWalletEdit(page, memo);
    await (await settingsLinkInEdit(dialog)).click();

    await discardButton(page).click();

    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(discardDialog(page)).toHaveCount(0);
    await page.goto(ENTRIES_PATH);
    const entry = listedEntry(page, memo);
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(WALLET_IN_USE);
    await expect(entry).not.toContainText(EDITED_MEMO);
  });
});

type Wording = {
  readonly form: string;
  readonly memo: string;
  readonly date: string;
  readonly dialog: string;
  readonly keep: string;
  readonly discard: string;
  readonly entryActions: string;
  readonly edit: string;
  readonly editTitle: string;
  readonly tip: string;
  readonly frequentEntries: string;
  readonly add: string;
  readonly addTitle: string;
  readonly noActiveAccountLink: string;
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    ...ENTRY_FORM_NAMES.en,
    dialog: DISCARD_TITLES.en,
    keep: KEEP_EDITING_NAME,
    discard: DISCARD_NAME,
    entryActions: ENTRY_MENU_NAMES.actions,
    edit: ENTRY_MENU_NAMES.edit,
    editTitle: ENTRY_MENU_NAMES.editTitle,
    tip: helpTipName(NOT_ACTIVE_ON_THIS_DAY),
    frequentEntries: LIST_NAME,
    add: ADD_TEMPLATE_NAME,
    addTitle: ADD_DIALOG_NAME,
    noActiveAccountLink: NO_ACTIVE_ACCOUNT_LINK,
  },
  ko: {
    ...ENTRY_FORM_NAMES.ko,
    dialog: DISCARD_TITLES.ko,
    keep: '\uACC4\uC18D \uC791\uC131',
    discard: '\uBC84\uB9AC\uAE30',
    entryActions: RECURRING_WORDING.ko.actions,
    edit: '\uC218\uC815',
    editTitle: '\uAC70\uB798 \uC218\uC815',
    tip: '\uC774 \uB0A0\uC9DC\uC5D0 \uD65C\uC131\uD654\uB418\uC9C0 \uC54A\uC740 \uACC4\uC815 \uC124\uBA85',
    frequentEntries: RECURRING_WORDING.ko.button,
    add: RECURRING_WORDING.ko.add,
    addTitle: RECURRING_WORDING.ko.addTitle,
    noActiveAccountLink: '\uC124\uC815\uC5D0\uC11C \uACC4\uC815\uC758 \uC0AC\uC6A9 \uAE30\uAC04 \uBC14\uAFB8\uAE30',
  },
  ja: {
    ...ENTRY_FORM_NAMES.ja,
    dialog: DISCARD_TITLES.ja,
    keep: '\u5165\u529B\u3092\u7D9A\u3051\u308B',
    discard: '\u7834\u68C4',
    entryActions: RECURRING_WORDING.ja.actions,
    edit: '\u7DE8\u96C6',
    editTitle: '\u4ED5\u8A33\u3092\u7DE8\u96C6',
    tip: '\u3053\u306E\u65E5\u306B\u6709\u52B9\u3067\u306F\u306A\u3044\u52D8\u5B9A\u79D1\u76EE\u306B\u3064\u3044\u3066',
    frequentEntries: RECURRING_WORDING.ja.button,
    add: RECURRING_WORDING.ja.add,
    addTitle: RECURRING_WORDING.ja.addTitle,
    noActiveAccountLink: '\u8A2D\u5B9A\u3067\u52D8\u5B9A\u79D1\u76EE\u306E\u4F7F\u7528\u671F\u9593\u3092\u5909\u66F4',
  },
};

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

async function openBooksIn(page: Page, language: Language): Promise<{ readonly memo: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addOldWallet(page);
  const memo = memoOf('Wallet');
  await postEntries(page, [{ ...WALLET_ENTRY, memo }]);
  await setEntryFormMode(page, 'Two-line mode');
  await chooseLanguageAtSettings(page, language);
  await page.goto(ENTRIES_PATH);
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
  await expectFormTakesInput(page.getByRole('form', { name: WORDING[language].form, exact: true }));
  return { memo };
}

for (const language of LANGUAGES) {
  const wording = WORDING[language];
  const dialog = (page: Page): Locator =>
    page.getByRole('dialog', { name: wording.dialog, exact: true });

  test.describe(`in ${language}`, () => {
    test('names the new entry in the question asked by a Sidebar link, and shows the one message for both when Edit entry holds unsaved input too', async ({ page }) => {
      test.slow();
      const { memo } = await openBooksIn(page, language);
      const form = page.getByRole('form', { name: wording.form, exact: true });
      await form.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await sidebarSettingsLink(page, language).click();

      await expect(dialog(page)).toBeVisible();
      await expectLeaveMessageAlone(dialog(page), language, 'fresh');
      await expect(dialog(page).getByRole('button', { name: wording.keep, exact: true })).toBeVisible();
      await expect(dialog(page).getByRole('button', { name: wording.discard, exact: true })).toBeVisible();
      await expect(page).toHaveURL(ENTRIES_URL);

      await dialog(page).getByRole('button', { name: wording.keep, exact: true }).click();
      await expect(dialog(page)).toBeHidden();

      const edit = await openEditEntry(listedEntry(page, memo), {
        actions: wording.entryActions,
        edit: wording.edit,
        editTitle: wording.editTitle,
      });
      await edit.getByLabel(wording.date, { exact: true }).fill(WALLET_ENDED);
      const tip = edit.getByRole('button', { name: wording.tip, exact: true });
      const shown = await openHelpTip(tip, notActiveExplanationIn(edit, WALLET));
      if (language === 'en') await expectExplains(shown, ...notActiveFacts(TWO_LINE_NEXT_STEP));
      await shown.getByRole('link', { name: CATALOGUE[language].settings, exact: true }).click();

      await expect(dialog(page)).toBeVisible();
      await expect(page.getByRole('dialog', { name: wording.dialog, exact: true })).toHaveCount(1);
      await expectLeaveMessageAlone(dialog(page), language, 'both');
      await expect(page).toHaveURL(ENTRIES_URL);

      await dialog(page).getByRole('button', { name: wording.discard, exact: true }).click();

      await expect(page).toHaveURL(SETTINGS_URL);
      await expect(dialog(page)).toHaveCount(0);
    });
  });
}

test('shows the one message for both, and returns to both inputs after Keep editing', async ({ page }) => {
  const { form, memo } = await openWalletEdit(page);
  await typeMemo(form);
  const dialog = await changeWalletEdit(page, memo);
  await (await settingsLinkInEdit(dialog)).click();

  await expect(discardDialog(page)).toHaveCount(1);
  await expectLeaveMessageAlone(discardDialog(page), 'en', 'both');

  await keepEditing(dialog, memoField(dialog), `${memo} ${EDITED_MEMO}`);

  await expect(dateField(dialog)).toHaveValue(shownDay(WALLET_ENDED));
  await expect(page).toHaveURL(ENTRIES_URL);
  await expectMemoKept(form);
});

type LeaveMessage = 'fresh' | 'changed' | 'both' | 'newTemplate' | 'changedTemplate' | 'several';

const LEAVE_PHRASES: Readonly<Record<LeaveMessage, string>> = {
  fresh: NEW_ENTRY_PHRASE,
  changed: CHANGED_ENTRY_PHRASE,
  both: BOTH_EXISTING_PHRASE,
  newTemplate: NEW_TEMPLATE_PHRASE,
  changedTemplate: CHANGED_TEMPLATE_PHRASE,
  several: SEVERAL_PHRASE,
};

async function expectLeaveMessageAlone(question: Locator, language: Language, shown: LeaveMessage): Promise<void> {
  if (language !== 'en') {
    await expectOneMessage(question);
    return;
  }
  const others = Object.values(LEAVE_PHRASES).filter((phrase) => phrase !== LEAVE_PHRASES[shown]);
  await expectMessageAlone(question, LEAVE_PHRASES[shown], others);
  if (shown === 'both') await expect(question).toContainText(BOTH_NEW_PHRASE);
}

async function openAddTemplateWithNoActiveAccount(
  page: Page,
  language: Language,
  formMemo = '',
): Promise<{ readonly form: Locator; readonly dialog: Locator; readonly link: Locator }> {
  const wording = WORDING[language];
  await signIn(page, { accountsStartOn: await dayInBrowser(page, 30) });
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
  await page.goto(ENTRIES_PATH);
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
  const form = page.getByRole('form', { name: wording.form, exact: true });
  await expectFormTakesInput(form);
  await form.getByLabel(wording.memo, { exact: true }).fill(formMemo);
  await page.getByRole('button', { name: wording.frequentEntries, exact: true }).click();
  const list = page.getByRole('dialog', { name: wording.frequentEntries, exact: true });
  await list.getByRole('button', { name: wording.add, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: wording.addTitle, exact: true });
  const link = dialog.getByRole('link', { name: wording.noActiveAccountLink, exact: true });
  await expect(link).toBeVisible();
  return { form, dialog, link };
}

for (const language of LANGUAGES) {
  const wording = WORDING[language];
  const question = (page: Page): Locator => page.getByRole('dialog', { name: wording.dialog, exact: true });

  test.describe(`the Settings link inside Add frequent entry in ${language}`, () => {
    test('asks with the message for an unsaved frequent entry alone when only the dialog is changed', async ({ page }) => {
      const { dialog, link } = await openAddTemplateWithNoActiveAccount(page, language);
      await dialog.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await link.click();

      await expectLeaveMessageAlone(question(page), language, 'newTemplate');
      await expect(page).toHaveURL(ENTRIES_URL);
    });

    test('asks with the one message for all alone when the entry form holds input too', async ({ page }) => {
      const { dialog, link } = await openAddTemplateWithNoActiveAccount(page, language, TYPED_MEMO);
      await dialog.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await link.click();

      await expectLeaveMessageAlone(question(page), language, 'several');
      await expect(page).toHaveURL(ENTRIES_URL);
    });
  });
}

async function askWithBothInputs(
  page: Page,
): Promise<{ readonly form: Locator; readonly dialog: Locator; readonly link: Locator }> {
  const opened = await openAddTemplateWithNoActiveAccount(page, 'en', TYPED_MEMO);
  await memoField(opened.dialog).fill(TYPED_MEMO);
  await opened.link.click();
  await expect(discardDialog(page)).toBeVisible();
  return opened;
}

test('keeps both inputs and puts focus back on the link after Keep editing in Add frequent entry', async ({ page }) => {
  const { form, dialog, link } = await askWithBothInputs(page);

  await keepEditingButton(page).click();

  await expect(discardDialog(page)).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(memoField(dialog)).toHaveValue(TYPED_MEMO);
  await expect(memoField(form)).toHaveValue(TYPED_MEMO);
  await expect(link).toBeFocused();
  await expect(page).toHaveURL(ENTRIES_URL);
});

test('arrives at Settings when Discard is chosen from Add frequent entry with both inputs held', async ({ page }) => {
  await askWithBothInputs(page);

  await discardButton(page).click();

  await expect(page).toHaveURL(SETTINGS_URL);
  await expect(discardDialog(page)).toHaveCount(0);
});

type TemplateDialog = {
  readonly name: string;
  readonly open: (page: Page) => Promise<Locator>;
};

const ADD_TEMPLATE: TemplateDialog = {
  name: ADD_DIALOG_NAME,
  open: async (page) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(page, 'Two-line mode');
    await addTemplateButton(await reopenList(page)).click();
    return addDialog(page);
  },
};

const EDIT_TEMPLATE: TemplateDialog = {
  name: EDIT_DIALOG_NAME,
  open: async (page) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(page, 'Two-line mode');
    const title = uniqueTitle('Lunch');
    await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
    await pressRowMenu(await reopenList(page), title, EDIT_ROW_NAME);
    return editTemplateDialog(page);
  },
};

const TEMPLATE_DIALOGS: readonly TemplateDialog[] = [
  ADD_TEMPLATE,
  EDIT_TEMPLATE,
  {
    name: SAVE_AS_FREQUENT_ENTRY,
    open: async (page) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const memo = memoOf('Saved as');
      await postEntries(page, [twoLine({ day: DAY, memo })]);
      await openEntryForm(page, 'Two-line mode');
      await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
      return saveAsDialog(page);
    },
  },
];

test('asks with the message for changes to a frequent entry alone when a changed Edit frequent entry is closed', async ({ page }) => {
  const dialog = await EDIT_TEMPLATE.open(page);
  await memoField(dialog).fill(TYPED_MEMO);

  await closeDialog(dialog);

  await expectLeaveMessageAlone(discardDialog(page), 'en', 'changedTemplate');
  await keepEditing(dialog, memoField(dialog), TYPED_MEMO);
});

const CLOSING_THE_TAB: Closing = 'closing the tab';

const CLOSINGS: readonly Closing[] = [CLOSING_THE_TAB, 'reloading the page'];

for (const closing of CLOSINGS) {
  test.describe(`the browser's own warning on ${closing}`, () => {
    test('is raised with unsaved input in the entry form', async ({ page }) => {
      const { form } = await openBooks(page);
      await memoField(form).click();
      await memoField(form).fill(TYPED_MEMO);

      expect(await warningsRaisedBy(page, closing)).toEqual(['beforeunload']);
    });
  });
}

test.describe(`the browser's own warning on ${CLOSING_THE_TAB}`, () => {
  for (const template of TEMPLATE_DIALOGS) {
    test(`is raised with a changed ${template.name}`, async ({ page }) => {
      const dialog = await template.open(page);
      await memoField(dialog).click();
      await memoField(dialog).fill(TYPED_MEMO);

      expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual(['beforeunload']);
    });
  }

  test('is not raised with an unchanged Add frequent entry', async ({ page }) => {
    const dialog = await ADD_TEMPLATE.open(page);
    await memoField(dialog).click();

    expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual([]);
  });

  test('is raised with unsaved input in Edit entry', async ({ page }) => {
    const { memo } = await openWalletEdit(page);
    const dialog = await openEditEntry(listedEntry(page, memo));
    await memoField(dialog).click();
    await memoField(dialog).fill(`${memo} ${EDITED_MEMO}`);

    expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual(['beforeunload']);
  });

  test('is not raised with an untouched entry form', async ({ page }) => {
    const { form } = await openBooks(page);
    await memoField(form).click();

    expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual([]);
  });

  test('is not raised once the input was put back to its fresh state', async ({ page }) => {
    const { form } = await openBooks(page);
    await memoField(form).click();
    await memoField(form).fill(TYPED_MEMO);
    await memoField(form).fill('');

    expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual([]);
  });

  test('is not raised with an Edit entry that holds what it opened with', async ({ page }) => {
    const { memo } = await openWalletEdit(page);
    const dialog = await openEditEntry(listedEntry(page, memo));
    await memoField(dialog).click();

    expect(await warningsRaisedBy(page, CLOSING_THE_TAB)).toEqual([]);
  });
});

async function fillBalancedEntry(form: Locator, memo: string, credit: string): Promise<void> {
  await fillHeading(form, { day: DAY, memo });
  await addLine(form, { side: 'Debit', account: 'Food', amount: '12500' });
  await addLine(form, { side: 'Credit', account: 'Cash', amount: credit });
}

async function expectTitleRefusal(alert: Locator, outcome: string): Promise<void> {
  await expect(alert).toContainText(outcome);
  await expect(alert).toContainText(TITLE_NAME);
  await expect(alert).toContainText(String(TITLE_MAX));
}

const DESCRIPTION = 'Typed before the save';

const BEFORE_BOOKS_OPEN = '1999-12-31';

type Probe = {
  readonly attempt: () => Promise<void>;
  readonly state: () => Promise<string>;
};

const typing = (field: Locator): Probe => ({
  attempt: async () => {
    await field.click({ force: true });
    await field.page().keyboard.type('7');
  },
  state: () => field.inputValue(),
});

type Caret = {
  readonly value: string;
  readonly setSelectionRange: (start: number, end: number) => void;
};

const erasing = (field: Locator): Probe => ({
  attempt: async () => {
    await field.click({ force: true });
    await field.evaluate((input: Caret) => {
      input.setSelectionRange(input.value.length, input.value.length);
    });
    await field.page().keyboard.press('Backspace');
  },
  state: () => field.inputValue(),
});

const choosing = (choice: Locator): Probe => ({
  attempt: () => choice.click({ force: true }),
  state: async () => String(await choice.isChecked()),
});

const statesOf = (probes: readonly Probe[]): Promise<readonly string[]> =>
  Promise.all(probes.map((probe) => probe.state()));

async function expectLocked(probes: readonly Probe[]): Promise<void> {
  const before = await statesOf(probes);
  for (const probe of probes) {
    await probe.attempt();
  }
  expect(await statesOf(probes)).toEqual(before);
}

async function expectChangeable(probes: readonly Probe[]): Promise<void> {
  for (const probe of probes) {
    const before = await probe.state();
    await probe.attempt();
    expect(await probe.state()).not.toEqual(before);
  }
}

type SavingEntryForm = {
  readonly form: Locator;
  readonly memo: string;
  readonly probes: readonly Probe[];
  readonly entered: readonly string[];
  readonly shown: () => Promise<readonly string[]>;
  readonly saving: { readonly release: () => void };
};

const countOf = (lines: Locator) => async (): Promise<string> => String(await lines.count());

const checkedOf = (choice: Locator) => async (): Promise<string> => String(await choice.isChecked());

const removing = (line: Locator): Probe => ({
  attempt: () => removeButton(line).click({ force: true }),
  state: countOf(line),
});

async function addWhileHeld(
  page: Page,
  mode: EntryFormMode,
  tooLong = false,
): Promise<SavingEntryForm> {
  const { form } = await openBooks(page, mode);
  const memo = memoOf('Held');
  const saving = await holdServerActions(page, ENTRIES_PATH);
  if (mode === 'Multi-line mode') {
    await fillBalancedEntry(form, memo, '12500');
  } else {
    await fillHeading(form, { day: DAY, memo });
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', 'Cash').check();
    await form.getByLabel(AMOUNT_NAME).fill('12500');
  }
  await titleField(form).fill(tooLong ? 'T'.repeat(TITLE_MAX + 1) : DESCRIPTION);
  const common = [typing(titleField(form)), typing(memoField(form)), erasing(dateField(form))];
  const probes =
    mode === 'Multi-line mode'
      ? [
          ...common,
          typing(lineAmount(form, 'Debit', 'Food')),
          choosing(accountTick(form, 'Debit', 'Transportation')),
          removing(lineGroup(form, 'Credit', 'Cash')),
        ]
      : [
          ...common,
          typing(form.getByLabel(AMOUNT_NAME)),
          choosing(accountChoice(form, 'Debit', 'Transportation')),
        ];
  const chosen =
    mode === 'Multi-line mode'
      ? [
          countOf(lineGroup(form, 'Debit', 'Food')),
          countOf(lineGroup(form, 'Credit', 'Cash')),
          () => lineAmount(form, 'Credit', 'Cash').inputValue(),
        ]
      : [
          checkedOf(accountChoice(form, 'Debit', 'Food')),
          checkedOf(accountChoice(form, 'Credit', 'Cash')),
        ];
  const shown = async (): Promise<readonly string[]> => [
    ...(await statesOf(probes)),
    ...(await Promise.all(chosen.map((read) => read()))),
  ];
  const entered = await shown();
  await submit(form);
  await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();
  return { form, memo, probes, entered, shown, saving };
}

async function saveEditWhileHeld(page: Page, tooLong = false): Promise<SavingEntryForm> {
  const { memo } = await openWalletEdit(page);
  const dialog = await openEditEntry(listedEntry(page, memo));
  const edited = `${memo} ${EDITED_MEMO}`;
  await memoField(dialog).fill(edited);
  await dateField(dialog).fill(WALLET_STILL_IN_USE);
  await titleField(dialog).fill(tooLong ? 'T'.repeat(TITLE_MAX + 1) : DESCRIPTION);
  const saving = await holdServerActions(page, ENTRIES_PATH);
  const probes = [
    typing(titleField(dialog)),
    typing(memoField(dialog)),
    erasing(dateField(dialog)),
    typing(dialog.getByLabel(AMOUNT_NAME)),
    choosing(accountChoice(dialog, 'Debit', 'Transportation')),
  ];
  const chosen = [
    checkedOf(accountChoice(dialog, 'Debit', 'Food')),
    checkedOf(accountChoice(dialog, 'Credit', WALLET)),
  ];
  const shown = async (): Promise<readonly string[]> => [
    ...(await statesOf(probes)),
    ...(await Promise.all(chosen.map((read) => read()))),
  ];
  const entered = await shown();
  await submit(dialog, SAVE_NAME);
  await expect(dialog.getByRole('button', { name: 'Saving...', exact: true })).toBeVisible();
  return { form: dialog, memo: edited, saving, probes, entered, shown };
}

const ENTRY_FORM_MODES: readonly EntryFormMode[] = ['Multi-line mode', 'Two-line mode'];

for (const mode of ENTRY_FORM_MODES) {
  test.describe(`the entry form in ${mode}`, () => {
    test('cannot be changed while it reads Adding..., keeps showing its values, and is a fresh form that can be typed in once the Entry is added', async ({ page }) => {
      const { form, memo, probes, entered, shown, saving } = await addWhileHeld(page, mode);

      await expectLocked(probes);
      expect(await shown()).toEqual(entered);
      await expect(titleField(form)).toHaveValue(DESCRIPTION);
      await expect(dateField(form)).toHaveValue(shownDay(DAY));
      await expect(memoField(form)).toHaveValue(memo);
      await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();

      saving.release();

      await expect(listedEntry(page, memo)).toHaveCount(1);
      await expect(form.getByRole('button', { name: ADD_ENTRY_NAME, exact: true })).toBeVisible();
      await expect(titleField(form)).toHaveValue('');
      await expect(memoField(form)).toHaveValue('');
      await titleField(form).fill(DESCRIPTION);
      await memoField(form).fill(TYPED_MEMO);
      await expect(titleField(form)).toHaveValue(DESCRIPTION);
      await expect(memoField(form)).toHaveValue(TYPED_MEMO);
    });

    test('can be changed again, with its values kept, once the save is refused', async ({ page }) => {
      const { form, memo, probes, entered, shown, saving } = await addWhileHeld(page, mode, true);

      saving.release();

      await expectTitleRefusal(form.locator('[role="alert"]'), ENTRY_NOT_ADDED_PHRASE);
      await expect(form.getByRole('button', { name: ADD_ENTRY_NAME, exact: true })).toBeVisible();
      await expect(memoField(form)).toHaveValue(memo);
      expect(await shown()).toEqual(entered);
      await expectChangeable(probes);
    });
  });
}

test.describe('Edit entry', () => {
  test('cannot be changed while it reads Saving..., and keeps showing its values', async ({ page }) => {
    const { form, memo, probes, entered, shown, saving } = await saveEditWhileHeld(page);

    await expectLocked(probes);
    expect(await shown()).toEqual(entered);
    await expect(titleField(form)).toHaveValue(DESCRIPTION);
    await expect(memoField(form)).toHaveValue(memo);
    await expect(dateField(form)).toHaveValue(shownDay(WALLET_STILL_IN_USE));
    await expect(form.getByRole('button', { name: 'Saving...', exact: true })).toBeVisible();

    saving.release();

    await expect(listedEntry(page, memo)).toHaveCount(1);
  });

  test('can be changed again, with its values kept, once the save is refused', async ({ page }) => {
    const { form, memo, probes, entered, shown, saving } = await saveEditWhileHeld(page, true);

    saving.release();

    await expectTitleRefusal(form.locator('[role="alert"]'), ENTRY_NOT_SAVED_PHRASE);
    await expect(form.getByRole('button', { name: SAVE_NAME, exact: true })).toBeVisible();
    await expect(memoField(form)).toHaveValue(memo);
    await expect(dateField(form)).toHaveValue(shownDay(WALLET_STILL_IN_USE));
    expect(await shown()).toEqual(entered);
    await expectChangeable(probes);
  });
});

test.describe('leaving while a save is in flight', () => {
  test('asks as usual while the entry form reads Adding... and arrives by itself once the Entry is added', async ({ page }) => {
    const { form } = await openBooks(page);
    const memo = memoOf('In flight');
    const saving = await holdServerActions(page, ENTRIES_PATH);
    await fillBalancedEntry(form, memo, '12500');
    await submit(form);
    await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();

    await (await settingsLinkInSidebar(page)).click();

    await expect(discardDialog(page)).toBeVisible();
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_PHRASE);
    await expect(page).toHaveURL(ENTRIES_URL);

    saving.release();

    await expect(page).toHaveURL(SETTINGS_URL);
    await expect(discardDialog(page)).toHaveCount(0);
    await page.goto(ENTRIES_PATH);
    await expect(listedEntry(page, memo)).toHaveCount(1);
  });

  test('keeps the question and shows the refusal with the input kept after a refused save', async ({ page }) => {
    const { form } = await openBooks(page);
    const memo = memoOf('Refused');
    const saving = await holdServerActions(page, ENTRIES_PATH);
    await fillBalancedEntry(form, memo, '5000');
    await submit(form);
    await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();
    await (await settingsLinkInSidebar(page)).click();
    await expect(discardDialog(page)).toBeVisible();

    saving.release();

    await expect(form.locator('[role="alert"]')).toContainText(UNBALANCED_PHRASE);
    await expect(discardDialog(page)).toBeVisible();
    await expect(page).toHaveURL(ENTRIES_URL);
    await keepEditingButton(page).click();
    await expect(discardDialog(page)).toBeHidden();
    await expect(form.getByRole('alert')).toContainText(UNBALANCED_PHRASE);
    await expect(memoField(form)).toHaveValue(memo);
    await expect(page).toHaveURL(ENTRIES_URL);
  });

  test('keeps the question with only the Edit entry message once the entry form is added while Edit entry holds a change', async ({ page }) => {
    const { form, memo } = await openWalletEdit(page);
    const added = memoOf('Added');
    const saving = await holdServerActions(page, ENTRIES_PATH);
    await submitTwoLineEntry(form, twoLine({ day: DAY, memo: added }));
    await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();
    const dialog = await openEditEntry(listedEntry(page, memo));
    await dateField(dialog).fill(WALLET_ENDED);
    await (await settingsLinkInEdit(dialog)).click();
    await expectLeaveMessageAlone(discardDialog(page), 'en', 'both');

    saving.release();

    await expect(listedEntry(page, added)).toHaveCount(1);
    await expect(discardDialog(page)).toBeVisible();
    await expectMessageAlone(discardDialog(page), CHANGED_ENTRY_PHRASE, [NEW_ENTRY_PHRASE]);
    await expect(page).toHaveURL(ENTRIES_URL);

    await keepEditing(dialog, dateField(dialog), shownDay(WALLET_ENDED));

    await expect(page).toHaveURL(ENTRIES_URL);
  });

  test('keeps the question, and Keep editing shows the refusal with the input kept, once the save is refused', async ({ page }) => {
    const { memo } = await openWalletEdit(page, 'Multi-line mode');
    const dialog = await openEditEntry(listedEntry(page, memo));
    const tooLong = 'T'.repeat(TITLE_MAX + 1);
    await titleField(dialog).fill(tooLong);
    await dateField(dialog).fill(BEFORE_BOOKS_OPEN);
    const remove = removeButton(dialog);
    await remove.first().click();
    await remove.first().click();
    await expect(remove).toHaveCount(0);
    const saving = await holdServerActions(page, ENTRIES_PATH);
    await submit(dialog, SAVE_NAME);
    await expect(dialog.getByRole('button', { name: 'Saving...', exact: true })).toBeVisible();
    await dialog.getByRole('link', { name: NO_ACTIVE_ACCOUNT_LINK, exact: true }).click();
    await expect(discardDialog(page)).toContainText(CHANGED_ENTRY_PHRASE);

    saving.release();

    await expectTitleRefusal(dialog.locator('[role="alert"]'), ENTRY_NOT_SAVED_PHRASE);
    await expect(discardDialog(page)).toBeVisible();
    await expect(page).toHaveURL(ENTRIES_URL);

    await keepEditing(dialog, dateField(dialog), shownDay(BEFORE_BOOKS_OPEN));

    await expectTitleRefusal(dialog.getByRole('alert'), ENTRY_NOT_SAVED_PHRASE);
    await expect(titleField(dialog)).toHaveValue(tooLong);
    await expect(remove).toHaveCount(0);
  });
});
