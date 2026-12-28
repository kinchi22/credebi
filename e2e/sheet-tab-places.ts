import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { CATEGORIES, trigger, fixToday, picker } from './date-presets';
import {
  AMOUNT,
  accountChoice,
  accountTick,
  addLineOnPhone,
  chooseAccountButton,
  closeButton,
  DAY,
  entryForm,
  findAnAccount,
  fillHeading,
  lineAmount,
  lineGroups,
  listedEntry,
  openAccountSheet,
  openEditEntry,
  openEntryForm,
  openTwoLineAccountSheet,
  pressDone,
  SIDES,
  submit,
  submitMultiLineEntry,
  submitTwoLineEntry,
  TITLE_MAX,
  twoLine,
  type Side,
} from './entries';
import { ENTRY_SEARCH_PATH, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { MCP_CLIENTS, openConnectionDialog, startConnectingButton, type EntryFormMode } from './settings';
import { LEFT, RIGHT, swipe } from './swipe';
import { expectTabSelected, selectTab, tabOf, tabpanelOf } from './tabs';
import { PHONE, WIDE_BELOW_SPLIT } from './viewport';

export const MODES: readonly EntryFormMode[] = ['Two-line mode', 'Multi-line mode'];

export function at<Item>(list: readonly Item[], index: number): Item {
  const item = list[index];
  if (item === undefined) throw new Error(`there is no item ${String(index)} in ${JSON.stringify(list)}`);
  return item;
}

export const ORIGINAL_TITLE = 'Groceries';

export const NEW_AMOUNT = '13000';

export const SHORT_AMOUNT = '12000';

export const DEBIT_PICKS = ['Food', 'Cash'] as const;

export const CREDIT_PICKS = ['Cash', 'Salary'] as const;

export const TOO_LONG_TITLE = 'T'.repeat(TITLE_MAX + 1);

export const DRAFT_TITLE = 'Weekly groceries';

export type Outcome = 'refused' | 'valid';

export type Draft = {
  readonly title: string;
  readonly memo: string;
  readonly debit: string;
  readonly credit: string;
  readonly refusal?: RegExp;
};

export type Own = (root: Locator, forward: boolean, round: number) => Promise<void>;

export type Missing = (form: Locator, forward: boolean) => Promise<void>;

export type Kit = {
  readonly mode: EntryFormMode;
  readonly openSheet: (scope: Locator) => Promise<Locator>;
  readonly leaveSheet: (sheet: Locator) => Promise<void>;
  readonly chip: (root: Locator) => Locator;
  readonly postOriginal: (form: Locator, memo: string) => Promise<void>;
  readonly chooseAccounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly fillAmounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly expectAmounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly draftOf: (outcome: Outcome, memo: string) => Draft;
};

export const chooseOnSide: Own = async (root, forward, round) => {
  const side: Side = forward ? 'Debit' : 'Credit';
  const pick = at(forward ? DEBIT_PICKS : CREDIT_PICKS, round);
  await accountChoice(root, side, pick).check();
};

export const leaveASideMissing: Missing = async (form, forward) => {
  await fillHeading(form, { day: DAY, memo: 'Swipe missing side' });
  await form.getByLabel('Amount').fill(AMOUNT);
  if (!forward) await selectTab(form, 'Credit');
  await accountChoice(form, forward ? 'Debit' : 'Credit', forward ? 'Food' : 'Cash').check();
};

export const TWO_LINE: Kit = {
  mode: 'Two-line mode',
  openSheet: (scope) => openTwoLineAccountSheet(scope, 'Debit'),
  leaveSheet: (sheet) => closeButton(sheet).click(),
  chip: (root) => accountChoice(root, 'Debit', 'Food'),
  postOriginal: (form, memo) => submitTwoLineEntry(form, twoLine({ day: DAY, title: ORIGINAL_TITLE, memo })),
  chooseAccounts: async (scope) => {
    const sheet = await openTwoLineAccountSheet(scope, 'Debit');
    await accountChoice(sheet, 'Debit', 'Food').check();
    await expectShowing(sheet, SIDES, 'Credit');
    await accountChoice(sheet, 'Credit', 'Cash').check();
    await expect(sheet).toBeHidden();
  },
  fillAmounts: (scope, draft) => scope.getByLabel('Amount').fill(draft.debit),
  expectAmounts: async (scope, draft) => {
    await expect(scope.getByLabel('Amount')).toHaveValue(draft.debit);
    await expect(chooseAccountButton(scope, 'Debit')).toContainText('Food');
    await expect(chooseAccountButton(scope, 'Credit')).toContainText('Cash');
  },
  draftOf: (outcome, memo) =>
    outcome === 'refused'
      ? {
          title: TOO_LONG_TITLE,
          memo,
          debit: NEW_AMOUNT,
          credit: NEW_AMOUNT,
          refusal: /description/i,
        }
      : { title: DRAFT_TITLE, memo, debit: NEW_AMOUNT, credit: NEW_AMOUNT },
};

export const MULTI_LINE: Kit = {
  mode: 'Multi-line mode',
  openSheet: (scope) => openAccountSheet(scope, 'Debit'),
  leaveSheet: pressDone,
  chip: (root) => accountTick(root, 'Debit', 'Food'),
  postOriginal: (form, memo) =>
    submitMultiLineEntry(form, {
      day: DAY,
      title: ORIGINAL_TITLE,
      memo,
      lines: [
        { side: 'Debit', account: 'Food', amount: AMOUNT },
        { side: 'Credit', account: 'Cash', amount: AMOUNT },
      ],
    }),
  chooseAccounts: async (scope, draft) => {
    await addLineOnPhone(scope, {
      side: 'Debit',
      account: 'Food',
      amount: draft.debit,
    });
    await addLineOnPhone(scope, {
      side: 'Credit',
      account: 'Cash',
      amount: draft.credit,
    });
  },
  fillAmounts: async (scope, draft) => {
    await lineAmount(scope, 'Debit', 'Food').fill(draft.debit);
    await lineAmount(scope, 'Credit', 'Cash').fill(draft.credit);
  },
  expectAmounts: async (scope, draft) => {
    await expect(lineGroups(scope)).toHaveCount(2);
    await expect(lineAmount(scope, 'Debit', 'Food')).toHaveValue(draft.debit);
    await expect(lineAmount(scope, 'Credit', 'Cash')).toHaveValue(draft.credit);
  },
  draftOf: (outcome, memo) =>
    outcome === 'refused'
      ? {
          title: DRAFT_TITLE,
          memo,
          debit: NEW_AMOUNT,
          credit: SHORT_AMOUNT,
          refusal: /balance/i,
        }
      : { title: DRAFT_TITLE, memo, debit: NEW_AMOUNT, credit: NEW_AMOUNT },
};

export const KIT_OF: Readonly<Record<EntryFormMode, Kit>> = {
  'Two-line mode': TWO_LINE,
  'Multi-line mode': MULTI_LINE,
};

export type Place = {
  readonly name: string;
  readonly names: readonly string[];
  readonly open: (page: Page) => Promise<Locator>;
  readonly find?: (root: Locator) => Locator;
  readonly own?: Own;
  readonly missing?: Missing;
  readonly reopen?: (page: Page) => Promise<Locator>;
  readonly chip?: (root: Locator) => Locator;
  readonly scrolls?: boolean;
  readonly varies?: boolean;
  readonly bar?: boolean;
  readonly keeps?: readonly KeptKind[];
};

export type SheetCaseKind = 'shared' | KeptKind;

type KeptKind =
  | 'settle'
  | 'tab by tab swipe'
  | 'strip swipe'
  | 'bar swipe'
  | 'close during a drag'
  | 'open without sliding'
  | 'non-neighbour tap'
  | 'panel height'
  | CauseName;

type CauseName =
  | 'a tap'
  | 'an arrow key'
  | 'a swipe'
  | 'the own rules of the form'
  | 'a submit that finds a Side without an Account';

export const keptAt = <Case extends { readonly kind: SheetCaseKind }>(
  { keeps }: Place,
  cases: readonly Case[],
): readonly Case[] =>
  keeps === undefined ? cases : cases.filter(({ kind }) => kind !== 'shared' && keeps.includes(kind));

export async function expectShowing(root: Locator, names: readonly string[], shown: string): Promise<void> {
  await expectTabSelected(root, names, shown);
  await expect(tabpanelOf(root)).toHaveCount(1);
  await expect(tabpanelOf(root)).toBeVisible();
  await expect(tabpanelOf(root)).toHaveAccessibleName(shown);
}

export const firstOf = (names: readonly string[]): string => at(names, 0);

export const secondOf = (names: readonly string[]): string => at(names, 1);

export const lastOf = (names: readonly string[]): string => at(names, names.length - 1);

export async function showFirst(names: readonly string[], root: Locator): Promise<void> {
  await tabOf(root, firstOf(names)).click();
  await expectShowing(root, names, firstOf(names));
}

export const accountSheetOnPhone =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> => {
    await page.setViewportSize(PHONE);
    await signIn(page);
    return kit.openSheet(await openEntryForm(page, kit.mode));
  };

export async function editDialogOnPhone(page: Page, kit: Kit): Promise<{ dialog: Locator; original: string }> {
  const original = `Swipe edit ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await kit.postOriginal(await openEntryForm(page, kit.mode), original);
  await expect(listedEntry(page, original)).toHaveCount(1);
  await page.setViewportSize(PHONE);
  return { dialog: await openEditEntry(listedEntry(page, original)), original };
}

export const editSheetOnPhone =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> =>
    kit.openSheet((await editDialogOnPhone(page, kit)).dialog);

export const pickerBelowSplit =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const form = await openEntryForm(page, kit.mode);
    await page.setViewportSize(WIDE_BELOW_SPLIT);
    await expect(tabOf(form, 'Debit')).toBeVisible();
    return form;
  };

export async function showDatePresets(page: Page): Promise<Locator> {
  await trigger(page).click();
  const sheet = picker(page);
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function datePresetsOnPhone(page: Page): Promise<Locator> {
  await signIn(page);
  await page.setViewportSize(PHONE);
  await fixToday(page, DAY);
  await page.goto(ENTRY_SEARCH_PATH);
  return showDatePresets(page);
}

export async function connectionDialogOnPhone(page: Page): Promise<Locator> {
  await signIn(page);
  await page.setViewportSize(PHONE);
  await page.goto(SETTINGS_PATH);
  return openConnectionDialog(startConnectingButton(page));
}

export const REPRESENTATIVE_KIT = TWO_LINE;

const KEPT_WIRING: readonly KeptKind[] = ['settle'];

const KEPT_AT_PICKER: readonly KeptKind[] = [
  ...KEPT_WIRING,
  'strip swipe',
  'the own rules of the form',
  'a submit that finds a Side without an Account',
];

const KEPT_AT_REMOUNTING_SHEET: readonly KeptKind[] = [
  ...KEPT_WIRING,
  'strip swipe',
  'bar swipe',
  'close during a drag',
  'open without sliding',
];

export const PLACES: readonly Place[] = [
  ...MODES.flatMap((mode): readonly Place[] => {
    const kit = KIT_OF[mode];
    const representative = kit === REPRESENTATIVE_KIT;
    const entrySheet: Place = {
      name: `the Account sheet of the entry form at 390px in ${mode}`,
      names: SIDES,
      open: accountSheetOnPhone(kit),
    };
    const picker: Place = {
      name: `the Account picker at 1024px in ${mode}`,
      names: SIDES,
      open: pickerBelowSplit(kit),
    };
    return [
      representative
        ? {
            ...entrySheet,
            find: findAnAccount,
            reopen: (page) => kit.openSheet(entryForm(page)),
            chip: kit.chip,
            scrolls: true,
            bar: true,
            own: chooseOnSide,
          }
        : { ...entrySheet, keeps: KEPT_WIRING },
      {
        name: `the Account sheet of Edit entry at 390px in ${mode}`,
        names: SIDES,
        open: editSheetOnPhone(kit),
        keeps: KEPT_WIRING,
      },
      representative
        ? { ...picker, find: findAnAccount, own: chooseOnSide, missing: leaveASideMissing, keeps: KEPT_AT_PICKER }
        : { ...picker, keeps: KEPT_WIRING },
    ];
  }),
  {
    name: 'the Date presets sheet at 390px',
    names: CATEGORIES,
    open: datePresetsOnPhone,
    varies: true,
    bar: true,
    reopen: showDatePresets,
    keeps: [...KEPT_AT_REMOUNTING_SHEET, 'tab by tab swipe', 'non-neighbour tap', 'panel height'],
  },
  {
    name: 'the Connection dialog at 390px',
    names: MCP_CLIENTS,
    open: connectionDialogOnPhone,
    bar: true,
    reopen: (page) => openConnectionDialog(startConnectingButton(page)),
    keeps: KEPT_AT_REMOUNTING_SHEET,
  },
];

export type CauseKind = {
  readonly name: CauseName;
  readonly applies: (place: Place) => boolean;
  readonly prepare?: (place: Place, root: Locator, forward: boolean) => Promise<void>;
  readonly run: (place: Place, root: Locator, forward: boolean, round: number) => Promise<void>;
};

export function ownOf(place: Place): Own {
  if (place.own === undefined) throw new Error(`${place.name} has no switch of the form's own`);
  return place.own;
}

export function missingOf(place: Place): Missing {
  if (place.missing === undefined) throw new Error(`${place.name} has no submit that finds a Side missing`);
  return place.missing;
}

export const CAUSE_KINDS: readonly CauseKind[] = [
  {
    name: 'a tap',
    applies: () => true,
    run: (place, root, forward) => tabOf(root, forward ? secondOf(place.names) : firstOf(place.names)).click(),
  },
  {
    name: 'an arrow key',
    applies: () => true,
    run: (place, root, forward) =>
      forward
        ? tabOf(root, firstOf(place.names)).press('ArrowRight')
        : tabOf(root, secondOf(place.names)).press('ArrowLeft'),
  },
  {
    name: 'a swipe',
    applies: () => true,
    run: (_place, root, forward) => swipe(tabpanelOf(root), { dx: forward ? LEFT : RIGHT }),
  },
  {
    name: 'the own rules of the form',
    applies: (place) => place.own !== undefined,
    run: (place, root, forward, round) => ownOf(place)(root, forward, round),
  },
  {
    name: 'a submit that finds a Side without an Account',
    applies: (place) => place.missing !== undefined,
    prepare: (place, root, forward) => missingOf(place)(root, forward),
    run: (_place, root) => submit(root),
  },
];
