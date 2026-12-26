import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { chooseLines, MULTI_LINE_AMOUNTS, openForm, openFrequentEntry } from './amount-expressions';
import { editTemplateDialog, memoField, openManaging, rowEdit, uniqueTitle } from './entry-templates';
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
} from './entries';
import { signIn } from './session';
import { type EntryFormMode } from './settings';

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

export const MODES = ['Two-line mode', 'Multi-line mode'] as const;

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

export const amountInput = (scope: Locator): Locator => scope.getByLabel('Amount', { exact: true });

export function lineField(scope: Locator, side: Side, account: Account): AmountField {
  const line = lineGroup(scope, side, account);
  return { input: amountInput(line), clear: clearButton(line) };
}

export const soleField = (scope: Locator): AmountField => ({
  input: amountInput(scope),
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
  const shown = (amount: string | undefined): string => Number(amount).toLocaleString('en-US');
  return mode === 'Two-line mode'
    ? [
        { account: 'Food', amount: shown(amounts[0]) },
        { account: 'Cash', amount: shown(amounts[0]) },
      ]
    : LINES[mode].map(({ account }, index) => ({ account, amount: shown(amounts[index]) }));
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
    save: form.getByRole('button', { name: 'Add entry', exact: true }),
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
      await rowEdit(await openManaging(page), title).click();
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
