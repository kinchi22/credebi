import { expect, type Locator, type Page } from '@playwright/test';
import { addAccount, BOOKS_OPEN, boxOf } from './accounts';
import { type Language } from './language';
import { amountCell, reportRow } from './report-tables';
import { shareCell } from './shares';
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

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

type Rectangle = { readonly right: number; readonly top: number; readonly bottom: number };

type Walked = {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Walked>;
  readonly ownerDocument: {
    createRange(): { selectNodeContents(node: Walked): void; getClientRects(): ArrayLike<Rectangle> };
  };
};

const lastRectOfText = (element: Walked, wanted: string): Rectangle | null => {
  const find = (node: Walked): Walked | null => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3 && child.textContent?.trim() === wanted) return child;
      const inner = find(child);
      if (inner !== null) return inner;
    }
    return null;
  };
  const found = find(element);
  if (found === null) return null;
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(found);
  const last = Array.from(range.getClientRects()).at(-1);
  return last === undefined ? null : { right: last.right, top: last.top, bottom: last.bottom };
};

type Marked = {
  readonly closest: (selector: string) => unknown;
  readonly querySelector: (selector: string) => unknown;
  readonly getAttribute: (name: string) => string | null;
  readonly ownerDocument: {
    readonly body: { append: (element: unknown) => void };
    readonly defaultView: { getComputedStyle: (element: unknown) => { readonly color: string } } | null;
    createElement: (tag: string) => { style: { color: string }; remove: () => void };
  };
};

const lookOf = (mark: Marked): { readonly control: boolean; readonly titled: boolean; readonly muted: boolean } => {
  const view = mark.ownerDocument.defaultView;
  const probe = mark.ownerDocument.createElement('span');
  probe.style.color = 'var(--color-text-muted)';
  mark.ownerDocument.body.append(probe);
  const muted = view?.getComputedStyle(probe).color;
  probe.remove();
  return {
    control: mark.closest('a, button, [role="button"], [tabindex]:not([tabindex="-1"])') !== null,
    titled: mark.getAttribute('title') !== null || mark.querySelector('title') !== null || mark.closest('[title]') !== null,
    muted: view?.getComputedStyle(mark).color === muted,
  };
};

export async function expectIcon(scope: Locator): Promise<Locator> {
  const mark = fixedMark(scope);
  await expect(mark, 'the anchor icon').toHaveCount(1);
  await expect(mark, 'the anchor icon').toBeVisible();
  await expect(mark, 'the anchor icon is hidden from assistive technology').toHaveAttribute('aria-hidden', 'true');
  const box = await boxOf(mark, 'the anchor icon');
  expect(box.width, 'the anchor icon is 14px wide').toBeCloseTo(14, 0);
  expect(box.height, 'the anchor icon is 14px high').toBeCloseTo(14, 0);
  expect(await mark.evaluate(lookOf), 'the anchor icon is a muted mark, not a control, with no tooltip').toEqual({
    control: false,
    titled: false,
    muted: true,
  });
  return mark;
}

export async function expectMarkAfterName(scope: Locator, name: string, shown: Language = 'en'): Promise<void> {
  const mark = await expectIcon(scope);
  const hidden = scope.getByText(FIXED_WORD[shown], { exact: true });
  await expect(hidden, 'the text that says the Account is fixed').toHaveCount(1);
  const hiddenBox = await boxOf(hidden, 'the text that says the Account is fixed');
  expect(hiddenBox.width, 'the text is visually hidden').toBeLessThanOrEqual(1);
  const text = await scope.evaluate(lastRectOfText, name);
  if (text === null) throw new Error(`${name} has no text on screen`);
  const box = await boxOf(mark, 'the anchor icon');
  expect(box.x - text.right, `the icon comes right after ${name}`).toBeGreaterThanOrEqual(-0.5);
  expect(box.x - text.right, `the icon comes right after ${name}`).toBeLessThanOrEqual(12);
  expect(box.y + box.height / 2, `the icon is on the line of ${name}`).toBeGreaterThanOrEqual(text.top);
  expect(box.y + box.height / 2, `the icon is on the line of ${name}`).toBeLessThanOrEqual(text.bottom);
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
