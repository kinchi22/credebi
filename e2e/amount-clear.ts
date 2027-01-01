import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  chooseLines,
  grouped,
  MULTI_LINE_AMOUNTS,
  onlyAmount,
  openForm,
  openFrequentEntry,
} from './amount-expressions';
import { editTemplateDialog, memoField, pressRowMenu, reopenList, uniqueTitle } from './entry-templates';
import {
  accountChoice,
  DAY,
  expectListed,
  fillHeading,
  lineGroup,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  titleField,
  type Account,
  type Line,
  type Side,
  ADD_ENTRY_NAME,
} from './entries';
import { signIn } from './session';
import { type EntryFormMode } from './settings';
import { MODES } from './sheet-tab-places';
import { PHONE, WIDE } from './viewport';

export type AmountField = {
  readonly input: Locator;
  readonly clear: Locator;
};

export type Arranged = {
  readonly scope: Locator;
  readonly announcedIn: Locator;
  readonly fields: readonly [AmountField, ...AmountField[]];
  readonly heading: readonly Locator[];
  readonly save: Locator;
  readonly expectAccountsKept: () => Promise<void>;
  readonly expectSaved: (amounts: readonly string[]) => Promise<void>;
};

export type ClearSurface = {
  readonly name: string;
  readonly mode: EntryFormMode;
  readonly arrange: (page: Page) => Promise<Arranged>;
};

export const VIEWPORTS = [
  { called: 'a phone width', viewport: PHONE, clearWidth: 32, removeSide: 32 },
  { called: 'a desktop width', viewport: WIDE, clearWidth: 24, removeSide: 28 },
] as const;

type PlacedLine = { readonly side: Side; readonly account: Account };

const LINES: Readonly<Record<EntryFormMode, readonly [PlacedLine, ...PlacedLine[]]>> = {
  'Two-line mode': [{ side: 'Debit', account: 'Food' }],
  'Multi-line mode': [
    { side: 'Debit', account: 'Food' },
    { side: 'Debit', account: 'Transportation' },
    { side: 'Credit', account: 'Cash' },
  ],
};

export const STARTING_AMOUNTS: Readonly<Record<EntryFormMode, readonly string[]>> = {
  'Two-line mode': ['500'],
  'Multi-line mode': ['500', '1000', '1500'],
};

export const clearButton = (scope: Locator, name = 'Clear amount'): Locator =>
  scope.getByRole('button', { name, exact: true });

export const removeButton = (scope: Locator): Locator =>
  scope.getByRole('button', { name: 'Remove', exact: true });

export function lineField(scope: Locator, side: Side, account: Account): AmountField {
  const line = lineGroup(scope, side, account);
  return { input: onlyAmount(line), clear: clearButton(line) };
}

export const soleField = (scope: Locator): AmountField => ({
  input: onlyAmount(scope),
  clear: clearButton(scope),
});

export function fieldsIn(scope: Locator, mode: EntryFormMode): readonly [AmountField, ...AmountField[]] {
  if (mode === 'Two-line mode') return [soleField(scope)];
  const [first, ...rest] = LINES[mode].map(({ side, account }) => lineField(scope, side, account));
  if (first === undefined) throw new Error('an Entry in Multi-line mode has lines');
  return [first, ...rest];
}

export async function fillAmounts(
  fields: readonly AmountField[],
  amounts: readonly string[],
): Promise<void> {
  for (const [index, { input }] of fields.entries()) {
    await input.fill(amounts[index] ?? '');
  }
}

const listedAmounts = (mode: EntryFormMode, amounts: readonly string[]): { account: string; amount: string }[] => {
  return mode === 'Two-line mode'
    ? [
        { account: 'Food', amount: grouped(amounts[0] ?? '') },
        { account: 'Cash', amount: grouped(amounts[0] ?? '') },
      ]
    : LINES[mode].map(({ account }, index) => ({ account, amount: grouped(amounts[index] ?? '') }));
};

const accountsKept = (scope: Locator, mode: EntryFormMode) => async (): Promise<void> => {
  if (mode === 'Two-line mode') {
    await expect(accountChoice(scope, 'Debit', 'Food')).toBeChecked();
    await expect(accountChoice(scope, 'Credit', 'Cash')).toBeChecked();
    return;
  }
  for (const { side, account } of LINES[mode]) {
    await expect(lineGroup(scope, side, account)).toBeVisible();
  }
};

export async function arrangeNewEntry(page: Page, mode: EntryFormMode): Promise<Arranged & { readonly memo: string }> {
  const form = await openForm(page, mode);
  const memo = memoOf('Cleared amount');
  await fillHeading(form, { day: DAY, title: 'Cleared', memo });
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', 'Cash').check();
  } else {
    await chooseLines(form, MULTI_LINE_AMOUNTS);
  }
  return {
    scope: form,
    announcedIn: page.locator('body'),
    fields: fieldsIn(form, mode),
    memo,
    heading: [form.getByLabel('Date'), titleField(form), memoField(form)],
    save: form.getByRole('button', { name: ADD_ENTRY_NAME, exact: true }),
    expectAccountsKept: accountsKept(form, mode),
    expectSaved: (amounts) => expectListed(page, memo, DAY, listedAmounts(mode, amounts)),
  };
}

export async function arrangeEditEntry(page: Page, mode: EntryFormMode): Promise<Arranged & { readonly memo: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const memo = memoOf('Cleared amount of a posted Entry');
  const amounts = STARTING_AMOUNTS[mode];
  const lines: readonly Line[] =
    mode === 'Two-line mode'
      ? [
          { side: 'Debit', account: 'Food', amount: amounts[0] ?? '' },
          { side: 'Credit', account: 'Cash', amount: amounts[0] ?? '' },
        ]
      : LINES[mode].map((line, index) => ({ ...line, amount: amounts[index] ?? '' }));
  await postEntries(page, [{ day: DAY, title: 'Cleared', memo, lines }]);
  await openEntryForm(page, mode);
  const dialog = await openEditEntry(listedEntry(page, memo));
  return {
    scope: dialog,
    announcedIn: dialog,
    fields: fieldsIn(dialog, mode),
    memo,
    heading: [dialog.getByLabel('Date'), titleField(dialog), memoField(dialog)],
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    expectAccountsKept: accountsKept(dialog, mode),
    expectSaved: async (saved) => {
      await expect(dialog).toBeHidden();
      await expectListed(page, memo, DAY, listedAmounts(mode, saved));
    },
  };
}

export async function arrangeTemplate(page: Page, mode: EntryFormMode): Promise<Arranged> {
  const title = uniqueTitle('Cleared');
  const dialog = await openFrequentEntry(page, mode, title);
  await memoField(dialog).fill('Kept memo');
  return {
    scope: dialog,
    announcedIn: dialog,
    fields: fieldsIn(dialog, mode),
    heading: [titleField(dialog), memoField(dialog)],
    save: dialog.getByRole('button', { name: 'Save', exact: true }),
    expectAccountsKept: accountsKept(dialog, mode),
    expectSaved: async (amounts) => {
      await expect(dialog).toBeHidden();
      await pressRowMenu(await reopenList(page), title, 'Edit');
      const saved = fieldsIn(editTemplateDialog(page), mode);
      for (const [index, { input }] of saved.entries()) {
        await expect(input).toHaveValue(amounts[index] ?? '');
      }
    },
  };
}

export const SURFACES: readonly ClearSurface[] = MODES.flatMap((mode) => [
  { name: `the entry form in ${mode}`, mode, arrange: (page: Page) => arrangeNewEntry(page, mode) },
  { name: `Edit entry in ${mode}`, mode, arrange: (page: Page) => arrangeEditEntry(page, mode) },
  { name: `the frequent entry dialog in ${mode}`, mode, arrange: (page: Page) => arrangeTemplate(page, mode) },
]);

export const MULTI_LINE_SURFACES: readonly { name: string; arrange: (page: Page) => Promise<Arranged> }[] = [
  { name: 'the entry form', arrange: (page) => arrangeNewEntry(page, 'Multi-line mode') },
  { name: 'Edit entry', arrange: (page) => arrangeEditEntry(page, 'Multi-line mode') },
  { name: 'the frequent entry dialog', arrange: (page) => arrangeTemplate(page, 'Multi-line mode') },
];
