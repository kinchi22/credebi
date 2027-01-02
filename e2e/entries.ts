import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { type AccountType, accountIdsByName, callProcedure, idNamed, withSession } from './seeding';
import { expectFormTakesInput, loadingIndicator } from './loading-indicator';
import { busySections } from './section-states';
import { BOOKS_OPEN, signIn } from './session';
import { setEntryFormMode, type EntryFormMode } from './settings';
import { expectTabSelected } from './tabs';
import { NOT_ACTIVE_ON_THIS_DAY } from './help-tip';

export const ENTRY_MENU_NAMES = { actions: 'Entry actions', edit: 'Edit', editTitle: 'Edit entry' } as const;
export const TITLE_NAME = 'Description';
export const AMOUNT_NAME = 'Amount';
export const ADD_ENTRY_NAME = 'Add entry';
export const SAVE_NAME = 'Save';
export const SAVING_NAME = 'Saving...';
export const ADDING_NAME = 'Adding...';
export const DELETING_NAME = 'Deleting...';

export const ENTRY_FORM_NAMES = {
  en: { form: 'New entry', memo: 'Memo', date: 'Date', submit: ADD_ENTRY_NAME },
  ko: { form: '\uC0C8 \uAC70\uB798', memo: '\uBA54\uBAA8', date: '\uB0A0\uC9DC', submit: '\uAC70\uB798 \uCD94\uAC00' },
  ja: { form: '\u4ED5\u8A33\u5165\u529B', memo: '\u30E1\u30E2', date: '\u65E5\u4ED8', submit: '\u4ED5\u8A33\u3092\u8FFD\u52A0' },
} as const;

export const AMOUNT = '12500';

export const amountShown = (formatted: string): RegExp =>
  new RegExp(`(?<![\\d,.-])${formatted}(?![\\d,.])`);

export const TWELVE_THOUSAND_FIVE_HUNDRED = amountShown('12,500');

export const DAY = '2026-09-15';

export const ACCOUNTS = [
  'Cash',
  'Bank deposits',
  'Credit card payable',
  'Opening balance equity',
  'Salary',
  'Food',
  'Transportation',
  'Other living expenses',
] as const;

export const ACCOUNT_GROUPS = ['Cash and deposits', 'Living expenses'] as const;

export type Account = (typeof ACCOUNTS)[number];

export type AddedAccount = { readonly added: string };

export type LineAccount = Account | AddedAccount;

export const nameOf = (account: LineAccount): string =>
  typeof account === 'string' ? account : account.added;

export const added = (name: string): AddedAccount => ({ added: name });

export const SIDES = ['Debit', 'Credit'] as const;

export const ACCOUNT_TYPES = ['Assets', 'Liabilities', 'Equity', 'Revenue', 'Expenses'] as const satisfies readonly AccountType[];

export type { AccountType };

export const BALANCE_DIRECTIONS = ['Increase', 'Decrease'] as const;

export type BalanceDirection = (typeof BALANCE_DIRECTIONS)[number];

export const BALANCE_DIRECTION: Readonly<Record<AccountType, Readonly<Record<Side, BalanceDirection>>>> = {
  Assets: { Debit: 'Increase', Credit: 'Decrease' },
  Liabilities: { Debit: 'Decrease', Credit: 'Increase' },
  Equity: { Debit: 'Decrease', Credit: 'Increase' },
  Revenue: { Debit: 'Decrease', Credit: 'Increase' },
  Expenses: { Debit: 'Increase', Credit: 'Decrease' },
};

export const groupName = (type: AccountType, side: Side): string =>
  `${type}, ${BALANCE_DIRECTION[type][side]}`;

export type PickRole = 'radio' | 'checkbox';

export type Side = (typeof SIDES)[number];

export type Heading = {
  readonly day: string;
  readonly title?: string;
  readonly memo: string;
};

export type TwoLineEntry = Heading & {
  readonly debitAccount: LineAccount;
  readonly creditAccount: LineAccount;
  readonly amount: string;
};

export type Line = {
  readonly side: Side;
  readonly account: LineAccount;
  readonly amount: string;
};

export type MultiLineEntry = Heading & {
  readonly lines: readonly Line[];
};

export const memoOf = (label: string): string => `${label} ${randomUUID()}`;

export const dateField = (form: Locator): Locator => form.getByLabel(ENTRY_FORM_NAMES.en.date, { exact: true });

export const entryOn = (
  day: string,
  memo: string,
  debitAccount: LineAccount,
  creditAccount: LineAccount,
  amount: string,
): TwoLineEntry => ({ day, memo, debitAccount, creditAccount, amount });

export const intoCash = (day: string, memo: string, amount: string): TwoLineEntry =>
  entryOn(day, memo, 'Cash', 'Opening balance equity', amount);

export const outOfCash = (day: string, memo: string, amount: string): TwoLineEntry =>
  entryOn(day, memo, 'Food', 'Cash', amount);

export const TITLE_MAX = 40;

export const ENTRY_NOT_ADDED_PHRASE = 'not added';
export const ENTRY_NOT_SAVED_PHRASE = 'not saved';
export const UNBALANCED_PHRASE = 'must balance';

export const MEMO_MAX = 200;

export const twoLine = (heading: Heading, creditAccount: Account = 'Cash'): TwoLineEntry => ({
  ...heading,
  debitAccount: 'Food',
  creditAccount,
  amount: AMOUNT,
});

export const titled = (
  title: string,
  memo: string,
  day = DAY,
  creditAccount: Account = 'Cash',
): TwoLineEntry => twoLine({ day, title, memo }, creditAccount);

export const entries = (page: Page): Locator => page.getByRole('region', { name: 'Entries' });

export const entryForm = (page: Page): Locator => page.getByRole('form', { name: ENTRY_FORM_NAMES.en.form });

export async function expectAccountLinksAndNoLoadingIndicator(page: Page): Promise<void> {
  await expect(page.getByTestId('entry').getByRole('link').first()).toBeVisible();
  await expect(loadingIndicator(page)).toHaveCount(0);
}

export const entrySearchForm = (page: Page): Locator =>
  page.getByRole('form', { name: 'Search entries' });

export const accountSideName = (side: Side): string => `${side} account`;

export const accountChoices = (form: Page | Locator, side: Side): Locator =>
  form.getByRole('radiogroup', { name: accountSideName(side), exact: true });

export const typeGroupName = (types: AccountType | readonly AccountType[]): RegExp =>
  new RegExp(`^(${[types].flat().join('|')})(, (${BALANCE_DIRECTIONS.join('|')}))?$`);

export const accountChart = (picker: Locator): Locator =>
  picker.getByRole('group', { name: typeGroupName(ACCOUNT_TYPES) });

export const accountChoice = (form: Locator, side: Side, account: string): Locator =>
  accountChart(accountChoices(form, side)).getByRole('radio', { name: account, exact: true });

export const accountTicks = (form: Page | Locator, side: Side): Locator =>
  form.getByRole('group', { name: `${side} accounts`, exact: true });

export const accountTick = (form: Locator, side: Side, account: LineAccount): Locator =>
  accountChart(accountTicks(form, side)).getByRole('checkbox', { name: nameOf(account), exact: true });

export const suggested = (picker: Locator): Locator =>
  picker.getByRole('group', { name: 'Suggested', exact: true });

export async function expectNamesInOrder(shown: Locator, names: readonly string[]): Promise<void> {
  await expect(shown).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(shown.nth(index)).toHaveAccessibleName(name);
  }
}

export async function expectSuggested(
  picker: Locator,
  role: PickRole,
  accounts: readonly LineAccount[],
): Promise<void> {
  await expect(picker).toBeVisible();
  if (accounts.length === 0) {
    await expect(suggested(picker)).toBeHidden();
    return;
  }
  await expectNamesInOrder(suggested(picker).getByRole(role), accounts.map(nameOf));
}

const lineName = (side: Side, account: LineAccount): string => `${side} ${nameOf(account)}`;

const LINE_CUE = `(, (${ACCOUNT_TYPES.join('|')}), (${BALANCE_DIRECTIONS.join('|')}))?`;

export const lineGroup = (form: Locator, side: Side, account: LineAccount): Locator =>
  form.getByRole('group', { name: new RegExp(`^${escaped(lineName(side, account))}${LINE_CUE}$`) });

export const lineAmount = (form: Locator, side: Side, account: LineAccount): Locator =>
  lineGroup(form, side, account).getByLabel(AMOUNT_NAME);

export const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const lineGroups = (form: Locator, ...added: readonly AddedAccount[]): Locator =>
  form.getByRole('group', {
    name: new RegExp(
      `^(${SIDES.join('|')}) (${[...ACCOUNTS, ...added.map(nameOf)].map(escaped).join('|')})${LINE_CUE}$`,
    ),
  });

export const notActiveMark = (line: Locator): Locator =>
  line.getByText(NOT_ACTIVE_ON_THIS_DAY, { exact: true });

const notActiveRefusal = (side: Side, account: LineAccount): string =>
  `${lineName(side, account)} is not active on this day. Remove that line, or choose a day on which its account is active.`;

export const notActiveAlert = (form: Locator, side: Side, account: LineAccount): Locator =>
  form.getByRole('alert').filter({ hasText: notActiveRefusal(side, account) });

export const addAccountButton = (form: Locator, side: Side): Locator =>
  form.getByRole('button', { name: `Add ${side.toLowerCase()} account`, exact: true });

export const chooseAccountButton = (form: Locator, side: Side): Locator =>
  form.getByRole('button', { name: `Choose ${side.toLowerCase()} account`, exact: true });

export const NO_ACCOUNT_CHOSEN = 'Choose an account';

export const findAnAccount = (sheet: Locator): Locator =>
  sheet.getByRole('searchbox', { name: 'Find an account', exact: true });

export const accountSheet = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Choose accounts', exact: true });

async function openSheetWith(button: Locator): Promise<Locator> {
  await button.click();
  const sheet = accountSheet(button.page());
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function openAccountSheet(form: Locator, side: Side): Promise<Locator> {
  return openSheetWith(addAccountButton(form, side));
}

export async function openTwoLineAccountSheet(form: Locator, side: Side): Promise<Locator> {
  return openSheetWith(chooseAccountButton(form, side));
}

export const doneButton = (sheet: Locator): Locator =>
  sheet.getByRole('button', { name: 'Done', exact: true });

export async function pressDone(sheet: Locator): Promise<void> {
  await doneButton(sheet).click();
  await expect(sheet).toBeHidden();
}

export const closeButton = (sheet: Locator): Locator =>
  sheet.getByRole('button', { name: 'Close', exact: true });

export async function expectSheetOnSide(sheet: Locator, side: Side): Promise<void> {
  await expectTabSelected(sheet, SIDES, side);
}

export async function expectPickerOnSide(
  picker: Locator,
  side: Side,
  groups: (scope: Locator, side: Side) => Locator = accountChoices,
): Promise<void> {
  await expectSheetOnSide(picker, side);
  await expect(groups(picker, side)).toBeVisible();
  for (const hidden of SIDES.filter((other) => other !== side)) {
    await expect(groups(picker, hidden)).toBeHidden();
  }
}

export const editDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: ENTRY_MENU_NAMES.editTitle, exact: true });

export const entryMenuButton = (entry: Locator, actions: string = ENTRY_MENU_NAMES.actions): Locator =>
  entry.getByRole('button', { name: actions, exact: true });

export const entryMenu = (page: Page): Locator => page.getByRole('menu');

export const entryMenuItem = (page: Page, name: string): Locator =>
  entryMenu(page).getByRole('menuitem', { name, exact: true });

export async function openEntryMenu(entry: Locator, actions: string = ENTRY_MENU_NAMES.actions): Promise<Locator> {
  await expect(busySections(entry.page())).toHaveCount(0);
  await entryMenuButton(entry, actions).click();
  const menu = entryMenu(entry.page());
  await expect(menu).toBeVisible();
  return menu;
}

export async function pressEntryMenuItem(entry: Locator, name: string, actions: string = ENTRY_MENU_NAMES.actions): Promise<void> {
  await openEntryMenu(entry, actions);
  await entryMenuItem(entry.page(), name).click();
}

export type EntryMenuNames = { readonly actions: string; readonly edit: string; readonly editTitle: string };

export async function openEditEntry(
  entry: Locator,
  names: EntryMenuNames = ENTRY_MENU_NAMES,
): Promise<Locator> {
  await pressEntryMenuItem(entry, names.edit, names.actions);
  const dialog = entry.page().getByRole('dialog', { name: names.editTitle, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function saveEdit(dialog: Locator): Promise<void> {
  await submit(dialog, SAVE_NAME);
  await expect(dialog).toBeHidden();
}

export async function editMemo(page: Page, from: string, to: string): Promise<void> {
  const dialog = await openEditEntry(listedEntry(page, from));
  await dialog.getByLabel(ENTRY_FORM_NAMES.en.memo).fill(to);
  await saveEdit(dialog);
  await expect(listedEntry(page, to)).toHaveCount(1);
}

export async function changeEntryDay(page: Page, memo: string, day: string): Promise<void> {
  const dialog = await openEditEntry(listedEntry(page, memo));
  await dialog.getByLabel(ENTRY_FORM_NAMES.en.date).fill(day);
  await saveEdit(dialog);
  await expect(listedEntry(page, memo)).toContainText(day);
}

export const deleteButton = (entry: Locator): Locator =>
  entry.getByRole('button', { name: 'Delete', exact: true });

export const deleteDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Delete entry', exact: true });

export async function openDelete(entry: Locator): Promise<Locator> {
  await pressEntryMenuItem(entry, 'Delete');
  const dialog = deleteDialog(entry.page());
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function deleteListed(entry: Locator): Promise<void> {
  const dialog = await openDelete(entry);
  await deleteButton(dialog).click();
  await expect(dialog).toBeHidden();
}

export const listedEntry = (page: Page, text: string): Locator =>
  page.getByTestId('entry').filter({ hasText: text });

export const listedHeading = (page: Page, heading: Heading): Locator =>
  listedEntry(page, heading.memo === '' ? (heading.title ?? '') : heading.memo);

export const titleField = (form: Locator, label: string = TITLE_NAME): Locator =>
  form.getByRole('combobox', { name: label, exact: true });

export async function expectTitleBeforeMemo(
  form: Locator,
  labels: { readonly title: string; readonly memo: string } = { title: TITLE_NAME, memo: ENTRY_FORM_NAMES.en.memo },
): Promise<void> {
  const inDocumentOrder = titleField(form, labels.title).or(form.getByLabel(labels.memo, { exact: true }));
  await expect(inDocumentOrder).toHaveCount(2);
  await expect(inDocumentOrder.nth(0)).toHaveAccessibleName(labels.title);
  await expect(inDocumentOrder.nth(1)).toHaveAccessibleName(labels.memo);
}

export const titleList = (page: Page): Locator => page.getByRole('listbox');

export const offeredTitles = (page: Page): Locator => titleList(page).getByRole('option');

export async function openTitleField(field: Locator): Promise<void> {
  await field.click();
  await field.fill('');
}

export async function expectOffered(page: Page, titles: readonly string[]): Promise<void> {
  await expect(offeredTitles(page)).toHaveText([...titles]);
}

export const offeredTitle = (page: Page, title: string): Locator =>
  titleList(page).getByRole('option', { name: title, exact: true });

const TITLE_TO_MEMO = '\\s*(?:[^\\p{L}\\p{N}\\s]\\s*)?';

const named = ({ title, memo }: Heading): string =>
  [title ?? '', memo]
    .filter((part) => part !== '')
    .map(escaped)
    .join(TITLE_TO_MEMO);

const AMOUNT_SHOWN = Number(AMOUNT).toLocaleString('en-US');

export const headingShowing = (heading: Heading, total = AMOUNT_SHOWN): RegExp =>
  new RegExp(
    `^\\s*${escaped(heading.day)}\\s*${named(heading)}\\s*(?:Total\\s*)?${escaped(total)}(?![\\d,.])`,
    'u',
  );

export async function openEntryForm(page: Page, mode: EntryFormMode): Promise<Locator> {
  await setEntryFormMode(page, mode);
  await page.goto('/entries');
  const form = entryForm(page);
  await expectFormTakesInput(form);
  return form;
}

export async function openMultiLineForm(
  page: Page,
  prepare?: (page: Page) => Promise<void>,
): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  if (prepare !== undefined) await prepare(page);
  const form = await openEntryForm(page, 'Multi-line mode');
  await expect(accountTicks(form, 'Debit')).toBeVisible();
  return form;
}

export async function fillHeading(form: Locator, heading: Heading): Promise<void> {
  await form.getByLabel(ENTRY_FORM_NAMES.en.date).fill(heading.day);
  if (heading.title !== undefined) {
    await titleField(form).fill(heading.title);
  }
  await form.getByLabel(ENTRY_FORM_NAMES.en.memo).fill(heading.memo);
}

export async function submit(form: Locator, name: typeof ADD_ENTRY_NAME | typeof SAVE_NAME = ADD_ENTRY_NAME): Promise<void> {
  await form.getByRole('button', { name, exact: true }).click();
}

export async function fillTwoLineEntry(form: Locator, entry: TwoLineEntry): Promise<void> {
  await fillHeading(form, entry);
  await accountChoice(form, 'Debit', nameOf(entry.debitAccount)).check();
  await accountChoice(form, 'Credit', nameOf(entry.creditAccount)).check();
  await form.getByLabel(AMOUNT_NAME).fill(entry.amount);
}

export async function submitTwoLineEntry(form: Locator, entry: TwoLineEntry): Promise<void> {
  await fillTwoLineEntry(form, entry);
  await submit(form);
}

export async function submitTwoLineEntryOnPhone(
  form: Locator,
  entry: TwoLineEntry,
): Promise<void> {
  await fillHeading(form, entry);
  const sheet = await openTwoLineAccountSheet(form, 'Debit');
  await accountChoice(sheet, 'Debit', nameOf(entry.debitAccount)).check();
  await expectSheetOnSide(sheet, 'Credit');
  await accountChoice(sheet, 'Credit', nameOf(entry.creditAccount)).check();
  await expect(sheet).toBeHidden();
  await form.getByLabel(AMOUNT_NAME).fill(entry.amount);
  await submit(form);
}

export async function addLineOnPhone(form: Locator, line: Line): Promise<void> {
  const sheet = await openAccountSheet(form, line.side);
  await accountTick(sheet, line.side, line.account).check();
  await pressDone(sheet);
  await lineAmount(form, line.side, line.account).fill(line.amount);
}

export async function addLine(form: Locator, line: Line): Promise<void> {
  await accountTick(form, line.side, line.account).check();
  await lineAmount(form, line.side, line.account).fill(line.amount);
}

export async function addLines(form: Locator, lines: readonly Line[]): Promise<void> {
  for (const line of lines) {
    await addLine(form, line);
  }
}

export async function tickEmpty(form: Locator, side: Side, account: LineAccount): Promise<void> {
  await accountTick(form, side, account).check();
  await expect(lineAmount(form, side, account)).toHaveValue('');
}

async function submitLines(
  form: Locator,
  entry: MultiLineEntry,
  add: (form: Locator, line: Line) => Promise<void>,
): Promise<void> {
  await fillHeading(form, entry);
  for (const line of entry.lines) {
    await add(form, line);
  }
  await submit(form);
}

export async function submitMultiLineEntry(form: Locator, entry: MultiLineEntry): Promise<void> {
  await submitLines(form, entry, addLine);
}

export async function submitMultiLineEntryOnPhone(
  form: Locator,
  entry: MultiLineEntry,
): Promise<void> {
  await submitLines(form, entry, addLineOnPhone);
}

const isMultiLine = (entry: TwoLineEntry | MultiLineEntry): entry is MultiLineEntry => 'lines' in entry;

export const linesOf = (entry: TwoLineEntry | MultiLineEntry): readonly Line[] =>
  isMultiLine(entry)
    ? entry.lines
    : [
        { side: 'Debit', account: entry.debitAccount, amount: entry.amount },
        { side: 'Credit', account: entry.creditAccount, amount: entry.amount },
      ];

export async function postEntries(
  page: Page,
  entries: readonly (TwoLineEntry | MultiLineEntry)[],
  batch = 1,
): Promise<void> {
  await withSession(page, async (api) => {
    const ids = await accountIdsByName(api);
    const idOf = (account: LineAccount): string => idNamed(ids, nameOf(account), 'account');
    for (let first = 0; first < entries.length; first += batch) {
      await Promise.all(
        entries.slice(first, first + batch).map((entry) =>
          callProcedure(api, 'entries.post', {
            entryDate: entry.day,
            title: entry.title ?? '',
            memo: entry.memo,
            lines: linesOf(entry).map(({ side, account, amount }) => ({
              account: idOf(account),
              side: side.toLowerCase(),
              amount: Number(amount),
            })),
          }),
        ),
      );
    }
  });
}

export async function expectDebitAndCreditColumns(list: Locator): Promise<void> {
  await expect(list.getByRole('columnheader', { name: 'Debit', exact: true })).toBeVisible();
  await expect(list.getByRole('columnheader', { name: 'Credit', exact: true })).toBeVisible();
}

export type Listed = { readonly account: string; readonly amount: string };

export async function expectListed(
  page: Page,
  memo: string,
  day: string,
  lines: readonly Listed[],
): Promise<void> {
  const entry = listedEntry(page, memo);
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText(day);
  const shown = entry.getByTestId('entry-line');
  await expect(shown).toHaveCount(lines.length);
  for (const [index, line] of lines.entries()) {
    await expect(shown.nth(index)).toContainText(line.account);
    await expect(shown.nth(index)).toContainText(amountShown(line.amount));
  }
}

export async function expectTitleRefusal(alert: Locator, outcome: string): Promise<void> {
  await expect(alert).toContainText(outcome);
  await expect(alert).toContainText(TITLE_NAME);
  await expect(alert).toContainText(String(TITLE_MAX));
}
