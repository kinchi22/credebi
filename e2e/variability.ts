import { expect, type Locator, type Page } from '@playwright/test';
import { addAccount, BOOKS_OPEN, boxOf } from './accounts';
import { colourOf } from './colour';
import { expectRightAfterName } from './ended-account-mark';
import { escaped } from './entries';
import { type Language } from './language';
import { amountCell, reportRow } from './report-tables';
import { mutedColour, shareCell } from './shares';
import { signIn } from './session';

export const FIXED_WORD: Readonly<Record<Language, string>> = {
  en: 'Fixed',
  ko: '\uACE0\uC815',
  ja: '\u56FA\u5B9A',
};

export type MarkedType = 'Expenses' | 'Revenue';

export const CHECKBOX_NAME: Readonly<Record<Language, Readonly<Record<MarkedType, string>>>> = {
  en: { Expenses: 'Fixed expense', Revenue: 'Fixed revenue' },
  ko: { Expenses: '\uACE0\uC815\uBE44', Revenue: '\uACE0\uC815 \uC218\uC775' },
  ja: { Expenses: '\u56FA\u5B9A\u8CBB', Revenue: '\u56FA\u5B9A\u53CE\u76CA' },
};

export const PART_NAMES: Readonly<Record<Language, Readonly<Record<MarkedType, readonly [string, string]>>>> = {
  en: { Expenses: ['Fixed expenses', 'Variable expenses'], Revenue: ['Fixed revenue', 'Variable revenue'] },
  ko: {
    Expenses: ['\uACE0\uC815\uBE44', '\uBCC0\uB3D9\uBE44'],
    Revenue: ['\uACE0\uC815 \uC218\uC775', '\uBCC0\uB3D9 \uC218\uC775'],
  },
  ja: {
    Expenses: ['\u56FA\u5B9A\u8CBB', '\u5909\u52D5\u8CBB'],
    Revenue: ['\u56FA\u5B9A\u53CE\u76CA', '\u5909\u52D5\u53CE\u76CA'],
  },
};

export const fixedName = (name: string, shown: Language = 'en'): RegExp =>
  new RegExp(`^${escaped(name)}\\s*${FIXED_WORD[shown]}$`);

export const fixedCheckbox = (dialog: Locator, type: MarkedType, shown: Language = 'en'): Locator =>
  dialog.getByRole('checkbox', { name: CHECKBOX_NAME[shown][type], exact: true });

export const anyFixedCheckbox = (dialog: Locator): Locator =>
  dialog.getByRole('checkbox', { name: /fixed/i });

export const fixedMark = (scope: Locator): Locator => scope.getByTestId('fixed-mark');

export const addFixed = (page: Page, type: MarkedType, name: string, group?: string): Promise<void> =>
  addAccount(page, type, {
    name,
    activeFrom: BOOKS_OPEN,
    fixed: true,
    ...(group === undefined ? {} : { group }),
  });

export async function signInWithFixedAccounts(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addFixed(page, 'Expenses', 'Rent');
  await addFixed(page, 'Revenue', 'Retainer');
}

type Marked = {
  readonly closest: (selector: string) => unknown;
  readonly querySelector: (selector: string) => unknown;
  readonly getAttribute: (name: string) => string | null;
};

const lookOf = (mark: Marked): { readonly control: boolean; readonly titled: boolean } => ({
  control: mark.closest('a, button, [role="button"], [tabindex]:not([tabindex="-1"])') !== null,
  titled: mark.getAttribute('title') !== null || mark.querySelector('title') !== null || mark.closest('[title]') !== null,
});

export async function expectIcon(scope: Locator): Promise<Locator> {
  const mark = fixedMark(scope);
  await expect(mark, 'the anchor icon').toHaveCount(1);
  await expect(mark, 'the anchor icon').toBeVisible();
  await expect(mark, 'the anchor icon is hidden from assistive technology').toHaveAttribute('aria-hidden', 'true');
  const box = await boxOf(mark, 'the anchor icon');
  expect(box.width, 'the anchor icon is 14px wide').toBeCloseTo(14, 0);
  expect(box.height, 'the anchor icon is 14px high').toBeCloseTo(14, 0);
  expect(await mark.evaluate(lookOf), 'the anchor icon is not a control and has no tooltip').toEqual({
    control: false,
    titled: false,
  });
  expect(await colourOf(mark), 'the anchor icon is muted').toBe(await mark.evaluate(mutedColour));
  return mark;
}

export async function expectFixedText(scope: Locator, shown: Language = 'en'): Promise<void> {
  const hidden = scope.getByText(FIXED_WORD[shown], { exact: true });
  await expect(hidden, 'the text that says the Account is fixed').toHaveCount(1);
  const box = await boxOf(hidden, 'the text that says the Account is fixed');
  expect(box.width, 'the text is visually hidden').toBeLessThanOrEqual(1);
}

export const nameIn = (scope: Locator, name: string): Locator => scope.getByText(name, { exact: true }).first();

export async function expectMarkAfterName(scope: Locator, name: string, shown: Language = 'en'): Promise<void> {
  const mark = await expectIcon(scope);
  await expectFixedText(scope, shown);
  await expectRightAfterName(mark, nameIn(scope, name), 'the anchor icon');
}

export async function expectNoMark(scope: Locator, shown: Language = 'en'): Promise<void> {
  await expect(scope).toBeVisible();
  await expect(fixedMark(scope)).toHaveCount(0);
  await expect(scope.getByText(FIXED_WORD[shown], { exact: true })).toHaveCount(0);
}

export const headerOf = (table: Locator, label: string | RegExp): Locator =>
  reportRow(table, label).getByRole('rowheader');

export async function expectAmountAndShare(
  table: Locator,
  label: string,
  amount: string,
  share: string,
): Promise<void> {
  await expect(amountCell(table, label), `the amount of ${label}`).toHaveText(amount);
  await expect(shareCell(table, label), `the Share of ${label}`).toHaveText(share);
}

export async function expectParts(
  table: Locator,
  type: MarkedType,
  fixed: readonly [amount: string, share: string],
  variable: readonly [amount: string, share: string],
): Promise<void> {
  const [fixedLabel, variableLabel] = PART_NAMES.en[type];
  await expectAmountAndShare(table, fixedLabel, ...fixed);
  await expectAmountAndShare(table, variableLabel, ...variable);
}
