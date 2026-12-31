import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { LARGEST_AMOUNT } from './difference-fill';
import { addDialog, addTemplateButton, reopenList } from './entry-templates';
import {
  accountChoice,
  accountTick,
  DAY,
  entryForm,
  fillHeading,
  memoOf,
  openEntryForm,
  titleField,
  type Account,
  type Side,
} from './entries';
import { signIn } from './session';
import { type EntryFormMode } from './settings';

export const REFUSED_AMOUNT = 'Enter a whole number above 0.';

export const REFUSED_TEMPLATE_AMOUNT: readonly (string | RegExp)[] = [
  /not saved/i,
  /whole number (above|greater than|over) (zero|0)/i,
  '1000',
  /decimal/i,
  /comma/i,
  /blank|empty/i,
];

export const AT_THE_LIMIT = `${'1+'.repeat(49)}10`;

export const PAST_THE_LIMIT = `${'1+'.repeat(50)}1`;

export const UNFINISHED_SUM = { called: 'an unfinished sum', typed: '1200+' } as const;

export const RESULT_TOO_LARGE = { called: 'a result too large for an amount', typed: `${LARGEST_AMOUNT}+1` } as const;

export const COMES_TO_ZERO = { called: 'an expression that comes to 0', typed: '500-500' } as const;

export const PLAIN_PAST_THE_LARGEST = {
  called: 'a plain number one past the largest amount',
  typed: String(BigInt(LARGEST_AMOUNT) + 1n),
} as const;

export const PLAIN_DECIMAL = { called: 'a plain decimal', typed: '12.5' } as const;

export const INVALID_EXPRESSIONS = [
  UNFINISHED_SUM,
  { called: 'a multiplication with no operator', typed: '2(3+4)' },
  { called: 'a number ending in a point', typed: '1.*2' },
  { called: 'a grouped number in a sum', typed: '1,200+350' },
  { called: 'a division by zero', typed: '1200/0' },
  { called: 'a negative result', typed: '100-500' },
  RESULT_TOO_LARGE,
  { called: 'an expression of 101 characters', typed: PAST_THE_LIMIT },
] as const;

export const ZERO_EXPRESSIONS = [
  COMES_TO_ZERO,
  { called: 'an expression that rounds to 0', typed: '1/3' },
] as const;

export const SPACED_EXPRESSIONS = [
  { called: 'a space inside a number', typed: '1 200+1' },
  { called: 'a space between two numbers', typed: '1200 350+10' },
] as const;

export const OVERSIZED_PLAIN_AMOUNTS = [
  PLAIN_PAST_THE_LARGEST,
  { called: 'a plain number of 101 digits', typed: '9'.repeat(101) },
] as const;

export const NOT_WHOLE_NUMBERS = [
  PLAIN_DECIMAL,
  { called: 'a plain grouped number', typed: '1,200' },
] as const;

export type LineOfAmounts = {
  readonly side: Side;
  readonly account: Account;
  readonly typed: string;
  readonly amount: string;
};

export const TWO_LINE_AMOUNT = { typed: '1200+350+480', amount: '2030' } as const;

export const MULTI_LINE_AMOUNTS: readonly LineOfAmounts[] = [
  { side: 'Debit', account: 'Food', typed: '1000+500', amount: '1500' },
  { side: 'Debit', account: 'Transportation', typed: '(100+200)*2', amount: '600' },
  { side: 'Credit', account: 'Cash', typed: '3000-900', amount: '2100' },
];

export const grouped = (amount: string): string => Number(amount).toLocaleString('en-US');

export const amountAnnounced = (amount: string): RegExp =>
  new RegExp(`(?<!\\d)${grouped(amount).replaceAll(',', ',?')}(?!\\d)`);

export const onlyAmount = (scope: Locator): Locator => scope.getByLabel('Amount', { exact: true });

export async function startTwoLineEntry(page: Page): Promise<{ form: Locator; memo: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');
  const memo = memoOf('Amount expression');
  await fillHeading(form, { day: DAY, memo });
  await accountChoice(form, 'Debit', 'Food').check();
  await accountChoice(form, 'Credit', 'Cash').check();
  return { form, memo };
}

export async function chooseLines(scope: Locator, lines: readonly LineOfAmounts[]): Promise<void> {
  for (const { side, account } of lines) {
    await accountTick(scope, side, account).check();
  }
}

export async function openForm(page: Page, mode: EntryFormMode): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, mode);
  return entryForm(page);
}

export async function openFrequentEntry(
  page: Page,
  mode: EntryFormMode,
  title: string,
): Promise<Locator> {
  await openForm(page, mode);
  const list = await reopenList(page);
  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await titleField(dialog).fill(title);
  if (mode === 'Two-line mode') {
    await accountChoice(dialog, 'Debit', 'Food').check();
    await accountChoice(dialog, 'Credit', 'Cash').check();
  } else {
    await chooseLines(dialog, MULTI_LINE_AMOUNTS);
  }
  return dialog;
}

export async function expectVisuallyHidden(text: Locator): Promise<void> {
  await expect(text).toHaveCount(1);
  const box = await text.boundingBox();
  expect(box?.width ?? 0, 'the text takes no visible width').toBeLessThanOrEqual(1);
  expect(box?.height ?? 0, 'the text takes no visible height').toBeLessThanOrEqual(1);
}
