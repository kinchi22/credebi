import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Locator, type Page, type Request } from '@playwright/test';
import { entryLineName } from './account-type-cues';
import {
  addOldWallet,
  dayInBrowser,
  BOOKS_OPEN,
  OLD_WALLET,
  WALLET_ENDED,
  WALLET_IN_USE,
  WALLET_STILL_IN_USE,
} from './accounts';
import { clickScrim, discardDialog, keepEditing } from './dialog';
import {
  accountChoice,
  accountTick,
  addLine,
  DAY,
  entryForm,
  fillHeading,
  findAnAccount,
  lineAmount,
  lineGroup,
  listedEntry,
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
} from './entries';
import {
  addDialog,
  addTemplateButton,
  editTemplateDialog,
  memoField as templateMemoField,
  openManaging,
  rowEdit,
  saveAsDialog,
  SAVE_AS_FREQUENT_ENTRY,
  saveTemplates,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { shownDay } from './day-input';
import {
  helpTipButton,
  multiLineNotActiveExplanation,
  NOT_ACTIVE_ON_THIS_DAY,
  openHelpTip,
  settingsLink,
  twoLineNotActiveExplanation,
} from './help-tip';
import { expectFormTakesInput } from './loading-indicator';
import { CATALOGUE, chooseLanguageAtSettings, sidebarSettingsLink, type Language } from './language';
import {
  ENTRIES_URL,
  ENTRY_SEARCH_PATH,
  holdServerActions,
  SETTINGS_PATH,
  SETTINGS_URL,
  UUID_V7,
} from './routes';
import { SESSION_COOKIE, signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { menu, sidebar } from './sidebar';
import { PHONE } from './viewport';

const NEW_ENTRY_MESSAGE = 'You have an unsaved entry. Leaving this page will discard it.';

const CHANGED_ENTRY_MESSAGE =
  'Your changes to this entry have not been saved. If you continue, they will be lost.';

const BOTH_MESSAGE =
  'You have unsaved changes to an existing entry and an unfinished new entry. Leaving this page will discard both.';

const NEW_TEMPLATE_MESSAGE = 'You have an unsaved frequent entry. If you continue, it will be discarded.';

const SEVERAL_MESSAGE = 'You have unsaved changes on this page. If you continue, they will be discarded.';

const ENTRIES_PATH = '/entries';

const UNBALANCED = 'Debits and credits must balance. Check the amount on each side.';

const WALLET = 'Old wallet';

const NO_ACTIVE_ACCOUNT_LINK = 'Change when your accounts are active in Settings';

const TYPED_MEMO = 'Half written';

const memoOf = (label: string): string => `${label} ${randomUUID()}`;

const memoField = (form: Locator): Locator => form.getByLabel('Memo', { exact: true });

const dateField = (form: Locator): Locator => form.getByLabel('Date', { exact: true });

const keepEditingButton = (page: Page): Locator =>
  discardDialog(page).getByRole('button', { name: 'Keep editing', exact: true });

const discardButton = (page: Page): Locator =>
  discardDialog(page).getByRole('button', { name: 'Discard', exact: true });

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

async function sidebarItem(page: Page, find: (navigation: Locator) => Locator): Promise<Locator> {
  if (await menu(page).isVisible()) {
    await menu(page).click();
    await expect(sidebar(page)).toBeVisible();
  }
  return find(sidebar(page));
}

const settingsLinkInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('link', { name: 'Settings', exact: true }));

const entriesLinkInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('link', { name: 'Entries', exact: true }));

const signOutInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('button', { name: 'Sign out', exact: true }));

const accountLink = (page: Page, seed: string): Locator =>
  listedEntry(page, seed).getByRole('link', { name: entryLineName('Food', 'Debit'), exact: true });

async function expectEntrySearchByAccount(page: Page): Promise<void> {
  await expect(page).toHaveURL(
    (url) => url.pathname === ENTRY_SEARCH_PATH && UUID_V7.test(url.searchParams.get('account') ?? ''),
  );
}

const hasSession = async (page: Page): Promise<boolean> =>
  (await page.context().cookies()).some((cookie) => cookie.name === SESSION_COOKIE);

async function expectSignedOut(page: Page): Promise<void> {
  await expect(page).not.toHaveURL(ENTRIES_URL);
  await expect.poll(() => hasSession(page)).toBe(false);
}

async function expectBothMessageAlone(
  dialog: Locator,
  messages: { readonly both: string; readonly fresh: string; readonly changed: string },
): Promise<void> {
  await expect(dialog).toContainText(messages.both);
  const text = await dialog.innerText();
  expect(text.split(messages.both).length - 1, `"${messages.both}" is shown once`).toBe(1);
  await expect(dialog).not.toContainText(messages.fresh);
  await expect(dialog).not.toContainText(messages.changed);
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

async function settingsLinkInForm(form: Locator): Promise<Locator> {
  const tip = helpTipButton(lineGroup(form, 'Debit', OLD_WALLET), NOT_ACTIVE_ON_THIS_DAY);
  return settingsLink(await openHelpTip(tip, multiLineNotActiveExplanation(WALLET)));
}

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

const LEAVERS: readonly Leaver[] = [SIDEBAR_LINK, ACCOUNT_LINK, SETTINGS_LINK, SIGN_OUT];

const LEAVERS_WITHOUT_WALLET: readonly Leaver[] = [SIDEBAR_LINK, ACCOUNT_LINK, SIGN_OUT];

type Closer = {
  readonly name: string;
  readonly close: (page: Page) => Promise<void>;
};

const CLOSERS: readonly Closer[] = [
  {
    name: 'Keep editing',
    close: async (page) => {
      await keepEditingButton(page).click();
    },
  },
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

for (const leaver of LEAVERS) {
  test.describe(`leaving by ${leaver.name} with unsaved input`, () => {
    test('opens Discard unsaved changes? naming the new entry and does not leave the Entries page', async ({ page }) => {
      const { form, seed } = await openBooks(page);

      await leaveWithInput(page, leaver, form, seed);

      const dialog = discardDialog(page);
      await expect(dialog).toContainText(NEW_ENTRY_MESSAGE);
      await expect(dialog).not.toContainText(CHANGED_ENTRY_MESSAGE);
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(page).toHaveURL(ENTRIES_URL);
      expect(await hasSession(page)).toBe(true);
    });

    test('goes on to where the User was going when Discard is chosen', async ({ page }) => {
      const { form, seed } = await openBooks(page);
      await leaveWithInput(page, leaver, form, seed);

      await discardButton(page).click();

      await leaver.arrive(page);
      await expect(discardDialog(page)).toHaveCount(0);
    });

    for (const closer of CLOSERS) {
      test(`stays on the page with every input kept and focus back on the control after ${closer.name}`, async ({ page }) => {
        const { form, seed } = await openBooks(page);
        const control = await leaveWithInput(page, leaver, form, seed);

        await closer.close(page);

        await expect(discardDialog(page)).toBeHidden();
        await expect(page).toHaveURL(ENTRIES_URL);
        await leaver.keptInput(form);
        await expect(control).toBeFocused();
        expect(await hasSession(page)).toBe(true);
      });
    }
  });
}

test.describe('leaving from the Sidebar drawer at 390px with unsaved input', () => {
  test.use({ viewport: PHONE });

  const DRAWER_LEAVERS: readonly Leaver[] = [SIDEBAR_LINK, SIGN_OUT];

  for (const leaver of DRAWER_LEAVERS) {
    test(`closes the drawer behind the question after ${leaver.name}`, async ({ page }) => {
      const { form, seed } = await openBooks(page);

      await leaveWithInput(page, leaver, form, seed);

      await expect(sidebar(page)).toBeHidden();
      await expect(page).toHaveURL(ENTRIES_URL);
      await expect(discardDialog(page)).toContainText(NEW_ENTRY_MESSAGE);
    });

    test(`goes on when Discard is chosen after ${leaver.name} from the drawer`, async ({ page }) => {
      const { form, seed } = await openBooks(page);
      await leaveWithInput(page, leaver, form, seed);

      await discardButton(page).click();

      await leaver.arrive(page);
    });

    for (const closer of CLOSERS) {
      test(`keeps every input and puts focus on the menu button after ${closer.name} for ${leaver.name} from the drawer`, async ({ page }) => {
        const { form, seed } = await openBooks(page);
        await leaveWithInput(page, leaver, form, seed);

        await closer.close(page);

        await expect(discardDialog(page)).toBeHidden();
        await expect(page).toHaveURL(ENTRIES_URL);
        await expect(sidebar(page)).toBeHidden();
        await expect(menu(page)).toBeFocused();
        await leaver.keptInput(form);
        expect(await hasSession(page)).toBe(true);
      });
    }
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

for (const leaver of LEAVERS_WITHOUT_WALLET) {
  for (const state of FRESH_STATES) {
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

    await expect(discardDialog(page)).toContainText(NEW_ENTRY_MESSAGE);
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
      await form.getByLabel('Amount').fill('500');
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
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_MESSAGE);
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

  test('opens an Account link in a new tab without asking and keeps the input', async ({ page, context }) => {
    const { form, seed } = await openBooks(page);
    await typeMemo(form);

    const opened = documentRequestTo(context, ENTRY_SEARCH_PATH);
    await accountLink(page, seed).click({ modifiers: ['ControlOrMeta'] });
    const request = await opened;

    expect(new URL(request.url()).searchParams.get('account') ?? '').toMatch(UUID_V7);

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
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_MESSAGE);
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

async function settingsLinkInEdit(dialog: Locator): Promise<Locator> {
  const tip = helpTipButton(dialog, NOT_ACTIVE_ON_THIS_DAY);
  return settingsLink(await openHelpTip(tip, twoLineNotActiveExplanation(WALLET)));
}

test.describe('the Settings link inside Edit entry', () => {
  test('asks on the same rule with the existing entry message alone and does not leave', async ({ page }) => {
    const { memo } = await openWalletEdit(page);
    const dialog = await changeWalletEdit(page, memo);

    await (await settingsLinkInEdit(dialog)).click();

    await expect(discardDialog(page)).toBeVisible();
    await expect(discardDialog(page)).toContainText(CHANGED_ENTRY_MESSAGE);
    await expect(discardDialog(page)).not.toContainText(NEW_ENTRY_MESSAGE);
    await expect(page).toHaveURL(ENTRIES_URL);
  });

  for (const closer of CLOSERS) {
    test(`keeps the edit and puts focus back on the link after ${closer.name}`, async ({ page }) => {
      const { memo } = await openWalletEdit(page);
      const dialog = await changeWalletEdit(page, memo);
      const link = await settingsLinkInEdit(dialog);
      await link.click();
      await expect(discardDialog(page)).toBeVisible();

      await closer.close(page);

      await expect(discardDialog(page)).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(dateField(dialog)).toHaveValue(shownDay(WALLET_ENDED));
      await expect(memoField(dialog)).toHaveValue(`${memo} ${EDITED_MEMO}`);
      await expect(link).toBeFocused();
      await expect(page).toHaveURL(ENTRIES_URL);
    });
  }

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
  readonly explanation: string;
  readonly fresh: string;
  readonly changed: string;
  readonly both: string;
  readonly frequentEntries: string;
  readonly manage: string;
  readonly add: string;
  readonly addTitle: string;
  readonly noActiveAccountLink: string;
  readonly newTemplate: string;
  readonly several: string;
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    form: 'New entry',
    memo: 'Memo',
    date: 'Date',
    dialog: 'Discard unsaved changes?',
    keep: 'Keep editing',
    discard: 'Discard',
    entryActions: 'Entry actions',
    edit: 'Edit',
    editTitle: 'Edit entry',
    tip: `About ${NOT_ACTIVE_ON_THIS_DAY}`,
    explanation: twoLineNotActiveExplanation(WALLET),
    fresh: NEW_ENTRY_MESSAGE,
    changed: CHANGED_ENTRY_MESSAGE,
    both: BOTH_MESSAGE,
    frequentEntries: 'Frequent entries',
    manage: 'Manage',
    add: 'Add',
    addTitle: 'Add frequent entry',
    noActiveAccountLink: NO_ACTIVE_ACCOUNT_LINK,
    newTemplate: NEW_TEMPLATE_MESSAGE,
    several: SEVERAL_MESSAGE,
  },
  ko: {
    form: '\uC0C8 \uAC70\uB798',
    memo: '\uBA54\uBAA8',
    date: '\uB0A0\uC9DC',
    dialog: '\uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uB0B4\uC6A9\uC744 \uBC84\uB9B4\uAE4C\uC694?',
    keep: '\uACC4\uC18D \uC791\uC131',
    discard: '\uBC84\uB9AC\uAE30',
    entryActions: '\uAC70\uB798 \uC791\uC5C5',
    edit: '\uC218\uC815',
    editTitle: '\uAC70\uB798 \uC218\uC815',
    tip: '\uC774 \uB0A0\uC9DC\uC5D0 \uD65C\uC131\uD654\uB418\uC9C0 \uC54A\uC740 \uACC4\uC815 \uC124\uBA85',
    explanation: `${WALLET}\uC740(\uB294) \uC0AC\uC6A9 \uAE30\uAC04 \uC548\uC5D0\uC11C\uB9CC \uC4F8 \uC218 \uC788\uC2B5\uB2C8\uB2E4. \uB0A0\uC9DC\uB97C \uBC14\uAFB8\uAC70\uB098, \uB2E4\uB978 \uACC4\uC815\uC744 \uACE0\uB974\uAC70\uB098, \uC124\uC815\uC5D0\uC11C \uAE30\uAC04\uC744 \uBC14\uAFB8\uC138\uC694.`,
    fresh: '\uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uAC70\uB798\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uD398\uC774\uC9C0\uB97C \uB5A0\uB098\uBA74 \uC785\uB825\uD55C \uB0B4\uC6A9\uC774 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.',
    changed: '\uAC70\uB798\uC758 \uC218\uC815 \uB0B4\uC6A9\uC774 \uC800\uC7A5\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uACC4\uC18D \uC9C4\uD589\uD558\uBA74 \uC218\uC815 \uB0B4\uC6A9\uC774 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.',
    both: '\uC218\uC815 \uC911\uC778 \uAC70\uB798\uC640 \uC0C8\uB85C \uC791\uC131 \uC911\uC778 \uAC70\uB798\uAC00 \uC800\uC7A5\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uD398\uC774\uC9C0\uB97C \uB5A0\uB098\uBA74 \uC785\uB825\uD55C \uB0B4\uC6A9\uC774 \uBAA8\uB450 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.',
    frequentEntries: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798',
    manage: '\uAD00\uB9AC',
    add: '\uCD94\uAC00',
    addTitle: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798 \uCD94\uAC00',
    noActiveAccountLink: '\uC124\uC815\uC5D0\uC11C \uACC4\uC815\uC758 \uC0AC\uC6A9 \uAE30\uAC04 \uBC14\uAFB8\uAE30',
    newTemplate: '\uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uC790\uC8FC \uC4F0\uB294 \uAC70\uB798\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uACC4\uC18D \uC9C4\uD589\uD558\uBA74 \uC785\uB825\uD55C \uB0B4\uC6A9\uC774 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.',
    several: '\uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uB0B4\uC6A9\uC774 \uC774 \uD398\uC774\uC9C0\uC5D0 \uC788\uC2B5\uB2C8\uB2E4. \uACC4\uC18D \uC9C4\uD589\uD558\uBA74 \uC785\uB825\uD55C \uB0B4\uC6A9\uC774 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.',
  },
  ja: {
    form: '\u4ED5\u8A33\u5165\u529B',
    memo: '\u30E1\u30E2',
    date: '\u65E5\u4ED8',
    dialog: '\u4FDD\u5B58\u3057\u3066\u3044\u306A\u3044\u5185\u5BB9\u3092\u7834\u68C4\u3057\u307E\u3059\u304B\uFF1F',
    keep: '\u5165\u529B\u3092\u7D9A\u3051\u308B',
    discard: '\u7834\u68C4',
    entryActions: '\u4ED5\u8A33\u306E\u64CD\u4F5C',
    edit: '\u7DE8\u96C6',
    editTitle: '\u4ED5\u8A33\u3092\u7DE8\u96C6',
    tip: '\u3053\u306E\u65E5\u306B\u6709\u52B9\u3067\u306F\u306A\u3044\u52D8\u5B9A\u79D1\u76EE\u306B\u3064\u3044\u3066',
    explanation: `${WALLET}\u306F\u4F7F\u7528\u671F\u9593\u5185\u3067\u306E\u307F\u4F7F\u3048\u307E\u3059\u3002\u65E5\u4ED8\u3092\u5909\u3048\u308B\u304B\u3001\u5225\u306E\u52D8\u5B9A\u79D1\u76EE\u3092\u9078\u3076\u304B\u3001\u8A2D\u5B9A\u3067\u671F\u9593\u3092\u5909\u66F4\u3057\u3066\u304F\u3060\u3055\u3044\u3002`,
    fresh: '\u4FDD\u5B58\u3055\u308C\u3066\u3044\u306A\u3044\u4ED5\u8A33\u304C\u3042\u308A\u307E\u3059\u3002\u3053\u306E\u30DA\u30FC\u30B8\u3092\u96E2\u308C\u308B\u3068\u3001\u5165\u529B\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002',
    changed: '\u4ED5\u8A33\u306E\u5909\u66F4\u5185\u5BB9\u304C\u4FDD\u5B58\u3055\u308C\u3066\u3044\u307E\u305B\u3093\u3002\u3053\u306E\u307E\u307E\u9032\u3080\u3068\u3001\u5909\u66F4\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002',
    both: '\u7DE8\u96C6\u4E2D\u306E\u4ED5\u8A33\u3068\u65B0\u3057\u304F\u5165\u529B\u4E2D\u306E\u4ED5\u8A33\u304C\u4FDD\u5B58\u3055\u308C\u3066\u3044\u307E\u305B\u3093\u3002\u3053\u306E\u30DA\u30FC\u30B8\u3092\u96E2\u308C\u308B\u3068\u3001\u4E21\u65B9\u306E\u5165\u529B\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002',
    frequentEntries: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33',
    manage: '\u7BA1\u7406',
    add: '\u8FFD\u52A0',
    addTitle: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33\u3092\u8FFD\u52A0',
    noActiveAccountLink: '\u8A2D\u5B9A\u3067\u52D8\u5B9A\u79D1\u76EE\u306E\u4F7F\u7528\u671F\u9593\u3092\u5909\u66F4',
    newTemplate: '\u4FDD\u5B58\u3055\u308C\u3066\u3044\u306A\u3044\u3088\u304F\u4F7F\u3046\u4ED5\u8A33\u304C\u3042\u308A\u307E\u3059\u3002\u3053\u306E\u307E\u307E\u9032\u3080\u3068\u3001\u5165\u529B\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002',
    several: '\u4FDD\u5B58\u3055\u308C\u3066\u3044\u306A\u3044\u5185\u5BB9\u304C\u3053\u306E\u30DA\u30FC\u30B8\u306B\u3042\u308A\u307E\u3059\u3002\u3053\u306E\u307E\u307E\u9032\u3080\u3068\u3001\u5165\u529B\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002',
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
  await expectFormTakesInput(page.getByRole('form', { name: WORDING[language].form, exact: true }));
  return { memo };
}

for (const language of LANGUAGES) {
  const wording = WORDING[language];
  const dialog = (page: Page): Locator =>
    page.getByRole('dialog', { name: wording.dialog, exact: true });

  test.describe(`in ${language}`, () => {
    test('names the new entry in the question asked by a Sidebar link', async ({ page }) => {
      await openBooksIn(page, language);
      const form = page.getByRole('form', { name: wording.form, exact: true });
      await form.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await sidebarSettingsLink(page, language).click();

      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page)).toContainText(wording.fresh);
      await expect(dialog(page)).not.toContainText(wording.changed);
      await expect(dialog(page).getByRole('button', { name: wording.keep, exact: true })).toBeVisible();
      await expect(dialog(page).getByRole('button', { name: wording.discard, exact: true })).toBeVisible();
      await expect(page).toHaveURL(ENTRIES_URL);
    });

    test('names the new entry in the question asked by Sign out', async ({ page }) => {
      await openBooksIn(page, language);
      const form = page.getByRole('form', { name: wording.form, exact: true });
      const memo = form.getByLabel(wording.memo, { exact: true });
      await memo.fill(TYPED_MEMO);
      await expect(memo).toHaveValue(TYPED_MEMO);

      await page
        .getByRole('navigation')
        .getByRole('button', { name: CATALOGUE[language].signOut, exact: true })
        .click();

      await expect(dialog(page)).toContainText(wording.fresh);
      await expect(page).toHaveURL(ENTRIES_URL);
    });

    test('shows the one message for both when the form and Edit entry hold unsaved input', async ({ page }) => {
      const { memo } = await openBooksIn(page, language);
      const form = page.getByRole('form', { name: wording.form, exact: true });
      await form.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);
      const edit = await openEditEntry(listedEntry(page, memo), {
        actions: wording.entryActions,
        edit: wording.edit,
        editTitle: wording.editTitle,
      });
      await edit.getByLabel(wording.date, { exact: true }).fill(WALLET_ENDED);
      const tip = edit.getByRole('button', { name: wording.tip, exact: true });
      const shown = await openHelpTip(tip, wording.explanation);
      await shown.getByRole('link', { name: CATALOGUE[language].settings, exact: true }).click();

      await expect(dialog(page)).toBeVisible();
      await expect(page.getByRole('dialog', { name: wording.dialog, exact: true })).toHaveCount(1);
      await expectBothMessageAlone(dialog(page), wording);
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
  await expectBothMessageAlone(discardDialog(page), {
    both: BOTH_MESSAGE,
    fresh: NEW_ENTRY_MESSAGE,
    changed: CHANGED_ENTRY_MESSAGE,
  });

  await keepEditing(dialog, memoField(dialog), `${memo} ${EDITED_MEMO}`);

  await expect(dateField(dialog)).toHaveValue(shownDay(WALLET_ENDED));
  await expect(page).toHaveURL(ENTRIES_URL);
  await expectMemoKept(form);
});

async function openAddTemplateWithNoActiveAccount(
  page: Page,
  language: Language,
  formMemo = '',
): Promise<{ readonly form: Locator; readonly dialog: Locator; readonly link: Locator }> {
  const wording = WORDING[language];
  await signIn(page, { accountsStartOn: await dayInBrowser(page, 30) });
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
  await page.goto(ENTRIES_PATH);
  const form = page.getByRole('form', { name: wording.form, exact: true });
  await expectFormTakesInput(form);
  await form.getByLabel(wording.memo, { exact: true }).fill(formMemo);
  await page.getByRole('button', { name: wording.frequentEntries, exact: true }).click();
  const list = page.getByRole('dialog', { name: wording.frequentEntries, exact: true });
  await list.getByRole('button', { name: wording.manage, exact: true }).click();
  await list.getByRole('button', { name: wording.add, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: wording.addTitle, exact: true });
  const link = dialog.getByRole('link', { name: wording.noActiveAccountLink, exact: true });
  await expect(link).toBeVisible();
  return { form, dialog, link };
}

async function expectMessageAlone(question: Locator, language: Language, shown: 'newTemplate' | 'several'): Promise<void> {
  const wording = WORDING[language];
  await expect(question).toContainText(wording[shown]);
  const text = await question.innerText();
  expect(text.split(wording[shown]).length - 1, `"${wording[shown]}" is shown once`).toBe(1);
  const others = (['fresh', 'changed', 'both', 'newTemplate', 'several'] as const).filter((other) => other !== shown);
  for (const other of others) {
    await expect(question).not.toContainText(wording[other]);
  }
}

for (const language of LANGUAGES) {
  const wording = WORDING[language];
  const question = (page: Page): Locator => page.getByRole('dialog', { name: wording.dialog, exact: true });

  test.describe(`the Settings link inside Add frequent entry in ${language}`, () => {
    test('asks with the message for an unsaved frequent entry alone when only the dialog is changed', async ({ page }) => {
      const { dialog, link } = await openAddTemplateWithNoActiveAccount(page, language);
      await dialog.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await link.click();

      await expectMessageAlone(question(page), language, 'newTemplate');
      await expect(page).toHaveURL(ENTRIES_URL);
    });

    test('asks with the one message for all alone when the entry form holds input too', async ({ page }) => {
      const { dialog, link } = await openAddTemplateWithNoActiveAccount(page, language, TYPED_MEMO);
      await dialog.getByLabel(wording.memo, { exact: true }).fill(TYPED_MEMO);

      await link.click();

      await expectMessageAlone(question(page), language, 'several');
      await expect(page).toHaveURL(ENTRIES_URL);
    });
  });
}

async function askWithBothInputs(
  page: Page,
): Promise<{ readonly form: Locator; readonly dialog: Locator; readonly link: Locator }> {
  const opened = await openAddTemplateWithNoActiveAccount(page, 'en', TYPED_MEMO);
  await templateMemoField(opened.dialog).fill(TYPED_MEMO);
  await opened.link.click();
  await expect(discardDialog(page)).toBeVisible();
  return opened;
}

test('keeps both inputs and puts focus back on the link after Keep editing in Add frequent entry', async ({ page }) => {
  const { form, dialog, link } = await askWithBothInputs(page);

  await keepEditingButton(page).click();

  await expect(discardDialog(page)).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(templateMemoField(dialog)).toHaveValue(TYPED_MEMO);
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
  name: 'Add frequent entry',
  open: async (page) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(page, 'Two-line mode');
    await addTemplateButton(await openManaging(page)).click();
    return addDialog(page);
  },
};

const TEMPLATE_DIALOGS: readonly TemplateDialog[] = [
  ADD_TEMPLATE,
  {
    name: 'Edit frequent entry',
    open: async (page) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      await openEntryForm(page, 'Two-line mode');
      const title = uniqueTitle('Lunch');
      await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
      await rowEdit(await openManaging(page), title).click();
      return editTemplateDialog(page);
    },
  },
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

type Closing = 'closing the tab' | 'reloading the page';

const CLOSINGS: readonly Closing[] = ['closing the tab', 'reloading the page'];

async function warningsRaisedBy(page: Page, closing: Closing): Promise<readonly string[]> {
  const raised: string[] = [];
  page.on('dialog', (dialog) => {
    raised.push(dialog.type());
    void dialog.accept();
  });
  if (closing === 'reloading the page') {
    await page.reload();
    await expect(entryForm(page)).toBeVisible();
    return raised;
  }
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => page.isClosed()).toBe(true);
  return raised;
}

for (const closing of CLOSINGS) {
  test.describe(`the browser's own warning on ${closing}`, () => {
    for (const template of TEMPLATE_DIALOGS) {
      test(`is raised with a changed ${template.name}`, async ({ page }) => {
        const dialog = await template.open(page);
        await templateMemoField(dialog).click();
        await templateMemoField(dialog).fill(TYPED_MEMO);

        expect(await warningsRaisedBy(page, closing)).toEqual(['beforeunload']);
      });
    }

    test('is not raised with an unchanged Add frequent entry', async ({ page }) => {
      const dialog = await ADD_TEMPLATE.open(page);
      await templateMemoField(dialog).click();

      expect(await warningsRaisedBy(page, closing)).toEqual([]);
    });

    test('is raised with unsaved input in the entry form', async ({ page }) => {
      const { form } = await openBooks(page);
      await memoField(form).click();
      await memoField(form).fill(TYPED_MEMO);

      expect(await warningsRaisedBy(page, closing)).toEqual(['beforeunload']);
    });

    test('is raised with unsaved input in Edit entry', async ({ page }) => {
      const { memo } = await openWalletEdit(page);
      const dialog = await openEditEntry(listedEntry(page, memo));
      await memoField(dialog).click();
      await memoField(dialog).fill(`${memo} ${EDITED_MEMO}`);

      expect(await warningsRaisedBy(page, closing)).toEqual(['beforeunload']);
    });

    test('is not raised with an untouched entry form', async ({ page }) => {
      const { form } = await openBooks(page);
      await memoField(form).click();

      expect(await warningsRaisedBy(page, closing)).toEqual([]);
    });

    test('is not raised once the input was put back to its fresh state', async ({ page }) => {
      const { form } = await openBooks(page);
      await memoField(form).click();
      await memoField(form).fill(TYPED_MEMO);
      await memoField(form).fill('');

      expect(await warningsRaisedBy(page, closing)).toEqual([]);
    });

    test('is not raised with an Edit entry that holds what it opened with', async ({ page }) => {
      const { memo } = await openWalletEdit(page);
      const dialog = await openEditEntry(listedEntry(page, memo));
      await memoField(dialog).click();

      expect(await warningsRaisedBy(page, closing)).toEqual([]);
    });
  });
}

async function fillBalancedEntry(form: Locator, memo: string, credit: string): Promise<void> {
  await fillHeading(form, { day: DAY, memo });
  await addLine(form, { side: 'Debit', account: 'Food', amount: '12500' });
  await addLine(form, { side: 'Credit', account: 'Cash', amount: credit });
}

const TITLE_ADD_REFUSAL = 'The entry was not added. The Description can be at most 40 characters.';

const TITLE_REFUSAL = 'The entry was not saved. The Description can be at most 40 characters.';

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

const erasing = (field: Locator): Probe => ({
  attempt: async () => {
    await field.click({ force: true });
    await field.page().keyboard.press('End');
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
  attempt: () => line.getByRole('button', { name: 'Remove', exact: true }).click({ force: true }),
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
    await form.getByLabel('Amount').fill('12500');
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
          typing(form.getByLabel('Amount')),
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
    typing(dialog.getByLabel('Amount')),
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
  await submit(dialog, 'Save');
  await expect(dialog.getByRole('button', { name: 'Saving...', exact: true })).toBeVisible();
  return { form: dialog, memo: edited, saving, probes, entered, shown };
}

const ENTRY_FORM_MODES: readonly EntryFormMode[] = ['Multi-line mode', 'Two-line mode'];

for (const mode of ENTRY_FORM_MODES) {
  test.describe(`the entry form in ${mode}`, () => {
    test('cannot be changed while it reads Adding..., and keeps showing its values', async ({ page }) => {
      const { form, memo, probes, entered, shown, saving } = await addWhileHeld(page, mode);

      await expectLocked(probes);
      expect(await shown()).toEqual(entered);
      await expect(titleField(form)).toHaveValue(DESCRIPTION);
      await expect(dateField(form)).toHaveValue(shownDay(DAY));
      await expect(memoField(form)).toHaveValue(memo);
      await expect(form.getByRole('button', { name: 'Adding...', exact: true })).toBeVisible();

      saving.release();

      await expect(listedEntry(page, memo)).toHaveCount(1);
    });

    test('is a fresh form that can be typed in once the Entry is added', async ({ page }) => {
      const { form, memo, saving } = await addWhileHeld(page, mode);

      saving.release();

      await expect(listedEntry(page, memo)).toHaveCount(1);
      await expect(form.getByRole('button', { name: 'Add entry', exact: true })).toBeVisible();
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

      await expect(form.locator('[role="alert"]')).toContainText(TITLE_ADD_REFUSAL);
      await expect(form.getByRole('button', { name: 'Add entry', exact: true })).toBeVisible();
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

    await expect(form.locator('[role="alert"]')).toContainText(TITLE_REFUSAL);
    await expect(form.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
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
    await expect(discardDialog(page)).toContainText(NEW_ENTRY_MESSAGE);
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

    await expect(form.locator('[role="alert"]')).toContainText(UNBALANCED);
    await expect(discardDialog(page)).toBeVisible();
    await expect(page).toHaveURL(ENTRIES_URL);
    await keepEditingButton(page).click();
    await expect(discardDialog(page)).toBeHidden();
    await expect(form.getByRole('alert')).toContainText(UNBALANCED);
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
    await expectBothMessageAlone(discardDialog(page), {
      both: BOTH_MESSAGE,
      fresh: NEW_ENTRY_MESSAGE,
      changed: CHANGED_ENTRY_MESSAGE,
    });

    saving.release();

    await expect(listedEntry(page, added)).toHaveCount(1);
    await expect(discardDialog(page)).toBeVisible();
    await expect(discardDialog(page)).toContainText(CHANGED_ENTRY_MESSAGE);
    await expect(discardDialog(page)).not.toContainText(NEW_ENTRY_MESSAGE);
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
    const remove = dialog.getByRole('button', { name: 'Remove', exact: true });
    await remove.first().click();
    await remove.first().click();
    await expect(remove).toHaveCount(0);
    const saving = await holdServerActions(page, ENTRIES_PATH);
    await submit(dialog, 'Save');
    await expect(dialog.getByRole('button', { name: 'Saving...', exact: true })).toBeVisible();
    await dialog.getByRole('link', { name: NO_ACTIVE_ACCOUNT_LINK, exact: true }).click();
    await expect(discardDialog(page)).toContainText(CHANGED_ENTRY_MESSAGE);

    saving.release();

    await expect(dialog.locator('[role="alert"]')).toContainText(TITLE_REFUSAL);
    await expect(discardDialog(page)).toBeVisible();
    await expect(page).toHaveURL(ENTRIES_URL);

    await keepEditing(dialog, dateField(dialog), shownDay(BEFORE_BOOKS_OPEN));

    await expect(dialog.getByRole('alert')).toContainText(TITLE_REFUSAL);
    await expect(titleField(dialog)).toHaveValue(tooLong);
    await expect(remove).toHaveCount(0);
  });
});
