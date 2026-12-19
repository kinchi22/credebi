import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import { animationsSeen, recordSlides } from './animations';
import { CATEGORIES, trigger, fixToday, picker } from './date-presets';
import {
  AMOUNT,
  accountChoice,
  accountSheet,
  accountTick,
  addLineOnPhone,
  chooseAccountButton,
  closeButton,
  DAY,
  entryForm,
  findAnAccount,
  fillHeading,
  headingShowing,
  lineAmount,
  lineGroups,
  listedEntry,
  openAccountSheet,
  openEditEntry,
  openEntryForm,
  openTwoLineAccountSheet,
  postEntries,
  pressDone,
  saveEdit,
  SIDES,
  submit,
  submitMultiLineEntry,
  submitTwoLineEntry,
  TITLE_MAX,
  titleField,
  twoLine,
  type Side,
} from './entries';
import { ENTRY_SEARCH_PATH, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { MCP_CLIENTS, openConnectionDialog, startConnectingButton, type EntryFormMode } from './settings';
import {
  EDGE_RESISTANCE,
  LOCK_PX,
  SETTLE_MS,
  SLOW_PX_PER_MS,
  areaHeight,
  heightOf,
  leftOf,
  panelId,
  panelWith,
  renderedPanels,
  expectUnreachable,
  scrollOf,
  scrollRange,
  scrollTo,
  trackHeights,
  trackLefts,
  widthOf,
  type Tracked,
} from './sheet-panels';
import { LEFT, RIGHT, hold, swipe, tap, type Swipe } from './swipe';
import { expectTabSelected, tabOf, tabpanelOf } from './tabs';
import { PHONE, WIDE, WIDE_BELOW_SPLIT, waitFrames } from './viewport';

const MODES: readonly EntryFormMode[] = ['Two-line mode', 'Multi-line mode'];

function at<Item>(list: readonly Item[], index: number): Item {
  const item = list[index];
  if (item === undefined) throw new Error(`there is no item ${String(index)} in ${JSON.stringify(list)}`);
  return item;
}

const ORIGINAL_TITLE = 'Groceries';

const NEW_AMOUNT = '13000';

const SHORT_AMOUNT = '12000';

const DEBIT_PICKS = ['Food', 'Cash'] as const;

const CREDIT_PICKS = ['Cash', 'Salary'] as const;

const TOO_LONG_TITLE = 'T'.repeat(TITLE_MAX + 1);

const DRAFT_TITLE = 'Weekly groceries';

type Outcome = 'refused' | 'valid';

type Draft = {
  readonly title: string;
  readonly memo: string;
  readonly debit: string;
  readonly credit: string;
  readonly refusal?: RegExp;
};

type Own = (root: Locator, forward: boolean, round: number) => Promise<void>;

type Missing = (form: Locator, forward: boolean) => Promise<void>;

type Kit = {
  readonly mode: EntryFormMode;
  readonly openSheet: (scope: Locator) => Promise<Locator>;
  readonly leaveSheet: (sheet: Locator) => Promise<void>;
  readonly chip: (root: Locator) => Locator;
  readonly postOriginal: (form: Locator, memo: string) => Promise<void>;
  readonly chooseAccounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly fillAmounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly expectAmounts: (scope: Locator, draft: Draft) => Promise<void>;
  readonly draftOf: (outcome: Outcome, memo: string) => Draft;
  readonly own?: Own;
  readonly missing?: Missing;
};

const chooseOnSide: Own = async (root, forward, round) => {
  const side: Side = forward ? 'Debit' : 'Credit';
  const pick = at(forward ? DEBIT_PICKS : CREDIT_PICKS, round);
  await accountChoice(root, side, pick).check();
};

const leaveASideMissing: Missing = async (form, forward) => {
  await fillHeading(form, { day: DAY, memo: 'Swipe missing side' });
  await form.getByLabel('Amount').fill(AMOUNT);
  if (!forward) await tabOf(form, 'Credit').click();
  await accountChoice(form, forward ? 'Debit' : 'Credit', forward ? 'Food' : 'Cash').check();
};

const TWO_LINE: Kit = {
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
  own: chooseOnSide,
  missing: leaveASideMissing,
};

const MULTI_LINE: Kit = {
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

const KIT_OF: Readonly<Record<EntryFormMode, Kit>> = {
  'Two-line mode': TWO_LINE,
  'Multi-line mode': MULTI_LINE,
};

type Place = {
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
};

async function expectShowing(root: Locator, names: readonly string[], shown: string): Promise<void> {
  await expectTabSelected(root, names, shown);
  await expect(tabpanelOf(root)).toHaveCount(1);
  await expect(tabpanelOf(root)).toBeVisible();
  await expect(tabpanelOf(root)).toHaveAccessibleName(shown);
}

const firstOf = (names: readonly string[]): string => at(names, 0);

const secondOf = (names: readonly string[]): string => at(names, 1);

const lastOf = (names: readonly string[]): string => at(names, names.length - 1);

async function showFirst(names: readonly string[], root: Locator): Promise<void> {
  await tabOf(root, firstOf(names)).click();
  await expectShowing(root, names, firstOf(names));
}

const accountSheetOnPhone =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> => {
    await page.setViewportSize(PHONE);
    await signIn(page);
    return kit.openSheet(await openEntryForm(page, kit.mode));
  };

async function editDialogOnPhone(page: Page, kit: Kit): Promise<{ dialog: Locator; original: string }> {
  const original = `Swipe edit ${randomUUID()}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await kit.postOriginal(await openEntryForm(page, kit.mode), original);
  await expect(listedEntry(page, original)).toHaveCount(1);
  await page.setViewportSize(PHONE);
  return { dialog: await openEditEntry(listedEntry(page, original)), original };
}

const editSheetOnPhone =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> =>
    kit.openSheet((await editDialogOnPhone(page, kit)).dialog);

const pickerBelowSplit =
  (kit: Kit) =>
  async (page: Page): Promise<Locator> => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const form = await openEntryForm(page, kit.mode);
    await page.setViewportSize(WIDE_BELOW_SPLIT);
    await expect(tabOf(form, 'Debit')).toBeVisible();
    return form;
  };

async function datePresetsOnPhone(page: Page): Promise<Locator> {
  await signIn(page);
  await page.setViewportSize(PHONE);
  await fixToday(page, DAY);
  await page.goto(ENTRY_SEARCH_PATH);
  await trigger(page).click();
  const sheet = picker(page);
  await expect(sheet).toBeVisible();
  return sheet;
}

async function connectionDialogOnPhone(page: Page): Promise<Locator> {
  await signIn(page);
  await page.setViewportSize(PHONE);
  await page.goto(SETTINGS_PATH);
  return openConnectionDialog(startConnectingButton(page));
}

const PLACES: readonly Place[] = [
  ...MODES.flatMap((mode): readonly Place[] => {
    const kit = KIT_OF[mode];
    const own = kit.own === undefined ? {} : { own: kit.own };
    const missing = kit.missing === undefined ? {} : { missing: kit.missing };
    return [
      {
        name: `the Account sheet of the entry form at 390px in ${mode}`,
        names: SIDES,
        open: accountSheetOnPhone(kit),
        find: findAnAccount,
        reopen: (page) => kit.openSheet(entryForm(page)),
        chip: kit.chip,
        scrolls: true,
        ...own,
      },
      {
        name: `the Account sheet of Edit entry at 390px in ${mode}`,
        names: SIDES,
        open: editSheetOnPhone(kit),
        find: findAnAccount,
      },
      {
        name: `the Account picker at 1024px in ${mode}`,
        names: SIDES,
        open: pickerBelowSplit(kit),
        find: findAnAccount,
        ...own,
        ...missing,
      },
    ];
  }),
  {
    name: 'the Date presets sheet at 390px',
    names: CATEGORIES,
    open: datePresetsOnPhone,
    varies: true,
    reopen: async (page) => {
      await trigger(page).click();
      const sheet = picker(page);
      await expect(sheet).toBeVisible();
      return sheet;
    },
  },
  {
    name: 'the Connection dialog at 390px',
    names: MCP_CLIENTS,
    open: connectionDialogOnPhone,
    varies: true,
    reopen: (page) => openConnectionDialog(startConnectingButton(page)),
  },
];

type CauseKind = {
  readonly name: string;
  readonly applies: (place: Place) => boolean;
  readonly prepare?: (place: Place, root: Locator, forward: boolean) => Promise<void>;
  readonly run: (place: Place, root: Locator, forward: boolean, round: number) => Promise<void>;
};

function ownOf(place: Place): Own {
  if (place.own === undefined) throw new Error(`${place.name} has no switch of the form's own`);
  return place.own;
}

function missingOf(place: Place): Missing {
  if (place.missing === undefined) throw new Error(`${place.name} has no submit that finds a Side missing`);
  return place.missing;
}

const CAUSE_KINDS: readonly CauseKind[] = [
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

function finite(seen: Tracked, id: string): readonly number[] {
  return (seen[id] ?? []).filter((left) => Number.isFinite(left));
}

function travelled(seen: Tracked, id: string, rest: 'first' | 'last'): number {
  const lefts = finite(seen, id);
  const origin = rest === 'first' ? lefts[0] : lefts.at(-1);
  if (origin === undefined) return 0;
  return lefts
    .map((left) => left - origin)
    .reduce((far, offset) => (Math.abs(offset) > Math.abs(far) ? offset : far), 0);
}

const TRAVEL_PX = 8;

const leaves = (seen: Tracked, id: string): number => {
  const far = travelled(seen, id, 'first');
  return Math.abs(far) < TRAVEL_PX ? 0 : Math.sign(far);
};

const enters = (seen: Tracked, id: string): number => {
  const far = travelled(seen, id, 'last');
  return Math.abs(far) < TRAVEL_PX ? 0 : Math.sign(far);
};

async function expectNear(read: () => Promise<number>, target: number, within = 1.5): Promise<void> {
  await expect.poll(async () => Math.abs((await read()) - target), { timeout: 4000 }).toBeLessThanOrEqual(within);
}

function expectSettledFrom(seen: Tracked, id: string, from: number, to: number): void {
  const lefts = finite(seen, id);
  const between = lefts.filter((left) => Math.abs(left - from) > 3 && Math.abs(left - to) > 3);
  expect(between.length, 'the panel passes between where it was let go and where it rests').toBeGreaterThan(0);
  expect(Math.max(...lefts)).toBeLessThanOrEqual(Math.max(from, to) + 1);
  expect(Math.min(...lefts)).toBeGreaterThanOrEqual(Math.min(from, to) - 1);
}

const slowOver = (distance: number): number => Math.abs(distance) / SLOW_PX_PER_MS;

for (const place of PLACES) {
  const { name, names } = place;
  const first = firstOf(names);
  const second = secondOf(names);
  const last = lastOf(names);

  test(`moves one tab per swipe in ${name}, left to the next and right to the previous, and never past either end`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);

    await swipe(panel, { dx: RIGHT });
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    for (const next of names.slice(1)) {
      await swipe(panel, { dx: LEFT });
      await expectShowing(root, names, next);
    }
    await swipe(panel, { dx: LEFT });
    await waitFrames(page, 10);
    await expectShowing(root, names, last);

    for (const previous of names.slice(0, -1).reverse()) {
      await swipe(panel, { dx: RIGHT });
      await expectShowing(root, names, previous);
    }
    await swipe(panel, { dx: RIGHT });
    await waitFrames(page, 10);
    await expectShowing(root, names, first);
  });

  test(`changes nothing in ${name} for a swipe that is short, mostly vertical, cancelled, started at a screen edge, on a mouse or a pen, and still switches for one that is not`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);
    const width = (page.viewportSize() ?? PHONE).width;
    const ignored: readonly (readonly [string, Swipe])[] = [
      ['short of a third of the width and slower than a flick', { dx: -40, over: 400 }],
      ['under 1.5 times as far across as down', { dx: LEFT, dy: 70 }],
      ['vertical', { dx: 0, dy: 120 }],
      ['cancelled', { dx: LEFT, cancel: true }],
      ['from the right edge', { dx: LEFT, from: { x: width - 20, y: 300 } }],
      ['by mouse', { dx: LEFT, pointer: 'mouse' }],
      ['by pen', { dx: LEFT, pointer: 'pen' }],
    ];

    for (const [what, gesture] of ignored) {
      await test.step(`a swipe ${what}`, async () => {
        await swipe(panel, gesture);
        await waitFrames(page, 10);
        await expectShowing(root, names, first);
      });
    }

    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    await swipe(panel, { dx: RIGHT, from: { x: 20, y: 300 } });
    await waitFrames(page, 10);
    await expectShowing(root, names, last);

    await showFirst(names, root);
    await swipe(panel, { dx: LEFT });
    await expectShowing(root, names, second);
  });

  test(`changes nothing in ${name} for a swipe that starts on the tab strip${place.find === undefined ? '' : ' or on Find an account'}, and still switches for one on the panel`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const outside = [root.getByRole('tablist'), ...(place.find === undefined ? [] : [place.find(root)])];

    for (const target of outside) {
      await swipe(target, { dx: LEFT });
      await waitFrames(page, 10);
      await expectShowing(root, names, first);
    }

    await swipe(tabpanelOf(root), { dx: LEFT });
    await expectShowing(root, names, second);
  });

  test(`switches tabs in ${name} on a tap, and on the arrow keys, the selected tab and the visible tabpanel agreeing`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);

    await tabOf(root, second).click();
    await expectShowing(root, names, second);

    await tabOf(root, second).press('ArrowLeft');
    await expectShowing(root, names, first);
    await tabOf(root, first).press('ArrowRight');
    await expectShowing(root, names, second);
  });

  for (const kind of CAUSE_KINDS.filter((each) => each.applies(place))) {
    for (const forward of [true, false]) {
      const from = forward ? first : second;
      const to = forward ? second : first;
      const direction = forward ? 'a later tab, from the right' : 'an earlier tab, from the left';

      test(`moves both panels of ${name} together, the outgoing leaving as the incoming enters from its tab's side, when ${kind.name} moves to ${direction}, and moves nothing when the User prefers reduced motion`, async ({ page }) => {
        const root = await place.open(page);
        await kind.prepare?.(place, root, forward);
        await tabOf(root, from).click();
        await expectShowing(root, names, from);
        const outgoing = await panelId(root, from);
        const incoming = await panelId(root, to);
        await waitFrames(page, 40);

        const moving = trackLefts(page, [outgoing, incoming], 700);
        await kind.run(place, root, forward, 0);
        await expectShowing(root, names, to);
        const seen = await moving;
        expect(leaves(seen, outgoing)).toBeCloseTo(forward ? -1 : 1, 0);
        expect(enters(seen, incoming)).toBeCloseTo(forward ? 1 : -1, 0);

        await tabOf(root, from).click();
        await expectShowing(root, names, from);
        await waitFrames(page, 60);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const still = trackLefts(page, [outgoing, incoming], 400);
        await kind.run(place, root, forward, 1);
        await expectShowing(root, names, to);
        const none = await still;
        expect(Math.abs(travelled(none, outgoing, 'first'))).toBeLessThan(1);
        expect(Math.abs(travelled(none, incoming, 'last'))).toBeLessThan(1);
      });
    }
  }
}

for (const mode of MODES) {
  const kit = KIT_OF[mode];

  test(`switches at the edges of the thresholds of a swipe in the Account sheet at 390px in ${mode}, and not one step inside them`, async ({ page }) => {
    const root = await accountSheetOnPhone(kit)(page);
    const panel = tabpanelOf(root);
    const third = (await widthOf(panel)) / 3;
    const right = PHONE.width - 25;
    const inside = PHONE.width - 24;
    const slow = (distance: number): Swipe => ({
      dx: -distance,
      over: distance / SLOW_PX_PER_MS,
    });
    const pairs: readonly (readonly [string, Swipe, Swipe])[] = [
      ['a third of the width', slow(Math.ceil(third) + 2), slow(Math.floor(third) - 2)],
      ['24px at the speed of a flick', { dx: -24, over: 40 }, { dx: -23, over: 40 }],
      ['0.3px/ms over the last 100ms', { dx: -60, over: 180 }, { dx: -60, over: 220 }],
      ['1.5 times as far across as down', { dx: -72, dy: 48 }, { dx: -72, dy: 49 }],
      ['25px from the right edge', { dx: LEFT, from: { x: right, y: 300 } }, { dx: LEFT, from: { x: inside, y: 300 } }],
    ];

    for (const [what, switches, stays] of pairs) {
      await test.step(what, async () => {
        await tabOf(root, 'Debit').click();
        await expectShowing(root, SIDES, 'Debit');
        await swipe(panel, stays);
        await waitFrames(page, 10);
        await expectShowing(root, SIDES, 'Debit');
        await swipe(panel, switches);
        await expectShowing(root, SIDES, 'Credit');
      });
    }

    await swipe(panel, { dx: RIGHT, from: { x: 24, y: 300 } });
    await waitFrames(page, 10);
    await expectShowing(root, SIDES, 'Credit');
    await swipe(panel, { dx: RIGHT, from: { x: 25, y: 300 } });
    await expectShowing(root, SIDES, 'Debit');
  });

  test(`lets a swipe that starts on an Account at 390px in ${mode} switch tabs without choosing it, and a tap still choose it`, async ({ page }) => {
    const root = await accountSheetOnPhone(kit)(page);
    const chip = kit.chip(root);
    const panel = tabpanelOf(root);

    await swipe(chip, { dx: LEFT, click: true }, panel);
    await expectShowing(root, SIDES, 'Credit');
    await tabOf(root, 'Debit').click();
    await expectShowing(root, SIDES, 'Debit');
    await expect(chip).not.toBeChecked();

    await tap(chip, panel);
    await tabOf(root, 'Debit').click();
    await expect(chip).toBeChecked();
  });
}

type ContextKit = {
  readonly fresh: boolean;
  readonly submitName: 'Add entry' | 'Save';
  readonly prepare: (page: Page, kit: Kit) => Promise<{ scope: Locator; anchor: (other: Page) => Promise<void> }>;
  readonly commit: (scope: Locator) => Promise<void>;
};

const CONTEXTS: Readonly<Record<'entry form' | 'Edit entry', ContextKit>> = {
  'entry form': {
    fresh: true,
    submitName: 'Add entry',
    prepare: async (page, kit) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const sentinel = `Swipe sentinel ${randomUUID()}`;
      await postEntries(page, [twoLine({ day: DAY, memo: sentinel })]);
      await page.setViewportSize(PHONE);
      return {
        scope: await openEntryForm(page, kit.mode),
        anchor: (other) => expect(listedEntry(other, sentinel)).toHaveCount(1),
      };
    },
    commit: (scope) => submit(scope),
  },
  'Edit entry': {
    fresh: false,
    submitName: 'Save',
    prepare: async (page, kit) => {
      const { dialog, original } = await editDialogOnPhone(page, kit);
      return {
        scope: dialog,
        anchor: (other) =>
          expect(listedEntry(other, original)).toContainText(
            headingShowing({ day: DAY, title: ORIGINAL_TITLE, memo: original }),
          ),
      };
    },
    commit: saveEdit,
  },
};

async function fillDraft(scope: Locator, kit: Kit, draft: Draft, fresh: boolean): Promise<void> {
  if (fresh) await kit.chooseAccounts(scope, draft);
  await fillHeading(scope, { day: DAY, title: draft.title, memo: draft.memo });
  await kit.fillAmounts(scope, draft);
}

async function expectDraft(scope: Locator, kit: Kit, draft: Draft): Promise<void> {
  await expect(scope.getByLabel('Date')).toHaveValue(shownDay(DAY));
  await expect(titleField(scope)).toHaveValue(draft.title);
  await expect(scope.getByLabel('Memo')).toHaveValue(draft.memo);
  await kit.expectAmounts(scope, draft);
  if (draft.refusal !== undefined) await expect(scope.getByRole('alert')).toContainText(draft.refusal);
}

for (const context of ['entry form', 'Edit entry'] as const) {
  const where = CONTEXTS[context];

  for (const mode of MODES) {
    const kit = KIT_OF[mode];

    for (const outcome of ['refused', 'valid'] as const) {
      const keeps =
        outcome === 'refused'
          ? 'the day, Title, memo, amounts, Entry lines and the validation message of a refused submit'
          : 'the day, Title, memo, amounts and Entry lines, with nothing submitted or saved until the User does';

      test(`keeps ${keeps} through swipes in the Account sheet of the ${context} at 390px in ${mode}, without closing the sheet`, async ({ page }) => {
        const memo = `Swipe draft ${randomUUID()}`;
        const draft = kit.draftOf(outcome, memo);
        const { scope, anchor } = await where.prepare(page, kit);
        await fillDraft(scope, kit, draft, where.fresh);
        if (draft.refusal !== undefined) {
          await submit(scope, where.submitName);
          await expect(scope.getByRole('alert')).toContainText(draft.refusal);
        }

        const sheet = await kit.openSheet(scope);
        await swipe(tabpanelOf(sheet), { dx: LEFT });
        await expectShowing(sheet, SIDES, 'Credit');
        await swipe(tabpanelOf(sheet), { dx: RIGHT });
        await expectShowing(sheet, SIDES, 'Debit');
        await expect(sheet).toBeVisible();
        await kit.leaveSheet(sheet);
        await expect(sheet).toBeHidden();

        await expect(scope).toBeVisible();
        await expectDraft(scope, kit, draft);

        const other = await page.context().newPage();
        await other.setViewportSize(PHONE);
        await other.goto('/entries');
        await anchor(other);
        await expect(listedEntry(other, memo)).toHaveCount(0);
        if (outcome === 'refused') {
          await other.close();
          return;
        }

        await where.commit(scope);
        await expect(listedEntry(page, memo)).toHaveCount(1);
        await other.reload();
        await expect(listedEntry(other, memo)).toHaveCount(1);
        await other.close();
      });
    }
  }
}

test('keeps the own tab switches of the form at 390px in Two-line mode: choosing an Account on one Side while the other has none, and a submit finding a Side without one', async ({ page }) => {
  const memo = `Swipe own switch ${randomUUID()}`;
  await page.setViewportSize(PHONE);
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');
  await fillHeading(form, { day: DAY, memo });
  await form.getByLabel('Amount').fill(AMOUNT);

  const chosen = await openTwoLineAccountSheet(form, 'Debit');
  await expectShowing(chosen, SIDES, 'Debit');
  await accountChoice(chosen, 'Debit', 'Food').check();
  await expectShowing(chosen, SIDES, 'Credit');
  await closeButton(chosen).click();
  await expect(chosen).toBeHidden();

  await submit(form);
  const sheet = accountSheet(page);
  await expect(sheet).toBeVisible();
  await expectShowing(sheet, SIDES, 'Credit');
});

test('shows the Credit tab by a swipe at 1024px in the Account picker beside the form, and the Debit tab again, keeping the Account chosen', async ({ page }) => {
  const form = await pickerBelowSplit(TWO_LINE)(page);

  await accountChoice(form, 'Debit', 'Food').check();
  await expectShowing(form, SIDES, 'Credit');
  await swipe(tabpanelOf(form), { dx: RIGHT });
  await expectShowing(form, SIDES, 'Debit');
  await expect(accountChoice(form, 'Debit', 'Food')).toBeChecked();
});

for (const mode of MODES) {
  test(`ignores a swipe on either Side of the Account picker at 1280px in ${mode}, where both Sides show side by side, and slides nothing, while the same swipe switches at 1024px`, async ({ page }) => {
    await signIn(page);
    await page.setViewportSize(WIDE);
    const form = await openEntryForm(page, mode);
    const panels = tabpanelOf(form);
    await expect(panels).toHaveCount(2);
    await expect(panels.nth(0)).toBeVisible();
    await expect(panels.nth(1)).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await waitFrames(page, 40);
    await recordSlides(page);

    await swipe(panels.nth(0), { dx: LEFT });
    await swipe(panels.nth(1), { dx: RIGHT });
    await swipe(panels.nth(0), { dx: RIGHT });
    await swipe(panels.nth(1), { dx: LEFT });

    await waitFrames(page, 40);
    await expect(panels.nth(0)).toBeVisible();
    await expect(panels.nth(1)).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    expect(await animationsSeen(page)).toBe(0);

    await page.setViewportSize(WIDE_BELOW_SPLIT);
    await expectShowing(form, SIDES, 'Debit');
    await swipe(tabpanelOf(form), { dx: LEFT });
    await expectShowing(form, SIDES, 'Credit');
    await expect.poll(() => animationsSeen(page), { timeout: 2000 }).toBeGreaterThan(0);
  });
}

const HELD_PX = 100;

const FLICK_MS = 50;

const FLICK_PX = 30;

for (const place of PLACES) {
  const { name, names } = place;
  const first = firstOf(names);
  const second = secondOf(names);
  const last = lastOf(names);
  const before = at(names, names.length - 2);

  test(`moves the shown panel of ${name} one for one with a held drag and shows the next panel beside it, the selected tab unchanged until the finger lifts`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const next = panelWith(root, await panelId(root, second));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_PX);
    await drag.to(-LOCK_PX - HELD_PX);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await expectNear(() => leftOf(next), rest + width - HELD_PX, 2);
    await expectTabSelected(root, names, first);

    await drag.to(-LOCK_PX - 40);
    await expectNear(() => leftOf(shown), rest - 40);
    await expectNear(() => leftOf(next), rest + width - 40, 2);
    await drag.to(-LOCK_PX);
    await expectNear(() => leftOf(shown), rest);
    await drag.release();
    await expectShowing(root, names, first);
    await expectNear(() => leftOf(shown), rest);
  });

  test(`shows the previous panel of ${name} beside the shown one, to its left, while a drag towards it is held`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    const shown = panelWith(root, await panelId(root, last));
    const previous = panelWith(root, await panelId(root, before));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(LOCK_PX);
    await drag.to(LOCK_PX + HELD_PX);
    await expectNear(() => leftOf(shown), rest + HELD_PX);
    await expectNear(() => leftOf(previous), rest - width + HELD_PX, 2);
    await expectTabSelected(root, names, last);
    await drag.cancel();
    await expectNear(() => leftOf(shown), rest);
  });

  test(`switches ${name} on release past a third of the panel area's width and returns short of it, however slowly it is dragged`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);
    const third = (await widthOf(panel)) / 3;

    await test.step('short of a third', async () => {
      const short = Math.floor(third) - 8;
      await swipe(panel, { dx: -short, over: slowOver(short) });
      await waitFrames(page, 10);
      await expectShowing(root, names, first);
    });

    await test.step('past a third', async () => {
      const past = Math.ceil(third) + 8;
      await swipe(panel, { dx: -past, over: slowOver(past) });
      await expectShowing(root, names, second);
    });

    await test.step('past a third the other way', async () => {
      const past = Math.ceil(third) + 8;
      await swipe(tabpanelOf(root), { dx: past, over: slowOver(past) });
      await expectShowing(root, names, first);
    });
  });

  test(`switches ${name} on a flick short of a third of the width, and returns on a flick back whatever the distance`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);
    const third = (await widthOf(panel)) / 3;
    const far = Math.ceil(third) + 60;

    const back = await hold(panel);
    await back.to(-LOCK_PX);
    await back.to(-far, 0, slowOver(far));
    await back.to(-far + FLICK_PX, 0, FLICK_MS);
    await back.release();
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    await swipe(tabpanelOf(root), { dx: -FLICK_PX, over: FLICK_MS });
    await expectShowing(root, names, second);
  });

  test(`gives a quarter as far as the finger past the first tab of ${name}, shows no other panel, and returns on release`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(LOCK_PX);
    await drag.to(LOCK_PX + HELD_PX);
    await expectNear(() => leftOf(shown), rest + HELD_PX * EDGE_RESISTANCE);
    expect(await renderedPanels(root)).toBe(1);
    await drag.release();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);
  });

  test(`gives a quarter as far as the finger past the last tab of ${name}, shows no other panel, and returns on release`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    const shown = panelWith(root, await panelId(root, last));
    const rest = await leftOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_PX);
    await drag.to(-LOCK_PX - HELD_PX);
    await expectNear(() => leftOf(shown), rest - HELD_PX * EDGE_RESISTANCE);
    expect(await renderedPanels(root)).toBe(1);
    await drag.release();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, last);
  });

  test(`settles the panels of ${name} from where the finger left them, to a return and to a switch`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const outgoingId = await panelId(root, first);
    const incomingId = await panelId(root, second);
    const shown = panelWith(root, outgoingId);
    const incoming = panelWith(root, incomingId);
    const rest = await leftOf(shown);
    const width = await widthOf(shown);
    const third = width / 3;

    const returning = Math.floor(third) - 8;
    const short = await hold(tabpanelOf(root));
    await short.to(-LOCK_PX);
    await short.to(-returning, 0, slowOver(returning));
    const released = await leftOf(shown);
    const settling = trackLefts(page, [outgoingId], SETTLE_MS * 3);
    await short.release();
    expectSettledFrom(await settling, outgoingId, released, rest);
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);

    const switching = Math.ceil(third) + 8;
    const long = await hold(tabpanelOf(root));
    await long.to(-LOCK_PX);
    await long.to(-switching, 0, slowOver(switching));
    const letGo = await leftOf(incoming);
    const outgoingLetGo = await leftOf(shown);
    const settled = trackLefts(page, [outgoingId, incomingId], SETTLE_MS * 3);
    await long.release();
    const seen = await settled;
    expectSettledFrom(seen, incomingId, letGo, rest);
    expectSettledFrom(seen, outgoingId, outgoingLetGo, rest - width);
    await expectNear(() => leftOf(incoming), rest);
    await expectShowing(root, names, second);
  });

  test(`ignores a gesture of ${name} that is mostly vertical when it has moved 10px, to its end, and keeps one that locked as horizontal locked however it moves`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);

    const vertical = await hold(tabpanelOf(root));
    await vertical.to(0, 20);
    await vertical.to(-200, 20);
    await waitFrames(page, 10);
    expect(await leftOf(shown)).toBeCloseTo(rest, 0);
    expect(await renderedPanels(root)).toBe(1);
    await vertical.release();
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    const sideways = await hold(tabpanelOf(root));
    await sideways.to(-LOCK_PX, 0);
    await sideways.to(-LOCK_PX - HELD_PX, 300);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await sideways.to(-LOCK_PX - HELD_PX, 0);
    await sideways.cancel();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);
  });

  test(`returns ${name} to the shown tab for a cancelled gesture and for a second finger, and switches nothing`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const cancelled = await hold(tabpanelOf(root));
    await cancelled.to(-LOCK_PX);
    await cancelled.to(-width, 0, 100);
    await cancelled.cancel();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);

    const touched = await hold(tabpanelOf(root));
    await touched.to(-LOCK_PX);
    await touched.to(-width, 0, 100);
    await touched.secondFinger();
    await expectNear(() => leftOf(shown), rest);
    await touched.release();
    await waitFrames(page, 10);
    await expectShowing(root, names, first);
  });

  test(`exposes only the selected tab's panel of ${name} to focus, a press and assistive technology while the next one is visible beside it`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const next = panelWith(root, await panelId(root, second));

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_PX);
    await drag.to(-LOCK_PX - HELD_PX);
    await expectNear(
      () => leftOf(next),
      (await leftOf(panelWith(root, await panelId(root, first)))) + (await widthOf(next)),
      2,
    );
    await expectUnreachable(next);
    await expect(tabpanelOf(root).filter({ visible: true })).toHaveCount(1);
    await drag.cancel();
  });

  test(`follows nothing and switches immediately in ${name} when the User prefers reduced motion, on the same rules at release`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const root = await place.open(page);
    await showFirst(names, root);
    const shownId = await panelId(root, first);
    const nextId = await panelId(root, second);
    const shown = panelWith(root, shownId);
    const rest = await leftOf(shown);
    const third = (await widthOf(shown)) / 3;

    const held = await hold(tabpanelOf(root));
    await held.to(-LOCK_PX);
    await held.to(-LOCK_PX - HELD_PX, 0, 300);
    await waitFrames(page, 10);
    expect(await leftOf(shown)).toBeCloseTo(rest, 0);
    expect(await renderedPanels(root)).toBe(1);
    await held.release();
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    const past = Math.ceil(third) + 8;
    const moving = trackLefts(page, [nextId], SETTLE_MS * 2);
    await swipe(tabpanelOf(root), { dx: -past, over: slowOver(past) });
    await expectShowing(root, names, second);
    expect(Math.abs(travelled(await moving, nextId, 'last'))).toBeLessThan(1);
    await expectNear(() => leftOf(panelWith(root, nextId)), rest);
  });

  if (place.reopen !== undefined) {
    const reopen = place.reopen;

    test(`switches nothing in ${name} when it closes during a drag, and opens again with its panels at rest`, async ({
      page,
    }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const shown = panelWith(root, await panelId(root, first));
      const rest = await leftOf(shown);

      const drag = await hold(tabpanelOf(root));
      await drag.to(-LOCK_PX);
      await drag.to(-LOCK_PX - HELD_PX);
      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();
      await drag.release();

      const again = await reopen(page);
      await expectShowing(again, names, first);
      expect(await renderedPanels(again)).toBe(1);
      const reshown = panelWith(again, await panelId(again, first));
      await expectNear(() => leftOf(reshown), rest);
    });
  }

  if (names.length > 2) {
    test(`moves only the two panels involved in ${name} when a tap goes between tabs that are not neighbours`, async ({
      page,
    }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const ids = await Promise.all(names.map((each) => panelId(root, each)));
      await waitFrames(page, 20);

      const moving = trackLefts(page, ids, 700);
      await tabOf(root, last).click();
      await expectShowing(root, names, last);
      const seen = await moving;

      expect(leaves(seen, at(ids, 0))).toBe(-1);
      expect(enters(seen, at(ids, ids.length - 1))).toBe(1);
      for (const between of ids.slice(1, -1)) {
        expect(finite(seen, between), 'a panel between the two tabs is never visible').toHaveLength(0);
      }
    });
  }

  if (place.varies === true) {
    test(`keeps the panel area of ${name} at the shown panel's height during a drag and eases to the new panel's height as a switch settles`, async ({
      page,
    }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const shown = panelWith(root, await panelId(root, first));
      const nextId = await panelId(root, second);
      const next = panelWith(root, nextId);
      const shownHeight = await heightOf(shown);

      const drag = await hold(tabpanelOf(root));
      await drag.to(-LOCK_PX);
      await drag.to(-LOCK_PX - HELD_PX);
      await expectNear(() => leftOf(next), (await leftOf(shown)) + (await widthOf(shown)), 2);
      const nextHeight = await heightOf(next);
      expect(Math.abs(nextHeight - shownHeight), 'the two panels differ in height').toBeGreaterThan(TRAVEL_PX);
      await expectNear(() => areaHeight(shown), shownHeight, 1);
      await drag.cancel();
      await expectShowing(root, names, first);
      await expectNear(() => areaHeight(shown), shownHeight, 1);

      const heights = trackHeights(page, nextId, SETTLE_MS * 3);
      await tabOf(root, second).click();
      await expectShowing(root, names, second);
      const area = await heights;
      expect(area.some((height) => Math.abs(height - shownHeight) > 2 && Math.abs(height - nextHeight) > 2)).toBe(true);
      expect(area.at(-1)).toBeCloseTo(nextHeight, 0);
    });
  }

  if (place.scrolls === true) {
    test(`keeps each Side's own scroll position in ${name} while it is open, starts each at its top, and forgets both once it closes`, async ({
      page,
    }) => {
      const reopen = place.reopen;
      if (reopen === undefined) throw new Error(`${name} cannot be opened again`);
      const root = await place.open(page);
      await page.setViewportSize({ width: PHONE.width, height: 480 });
      await showFirst(names, root);
      const debit = panelWith(root, await panelId(root, first));
      const credit = panelWith(root, await panelId(root, second));
      const debitRange = await scrollRange(debit);
      expect(debitRange, 'the Debit panel is long enough to scroll').toBeGreaterThan(60);
      await scrollTo(debit, 60);

      await tabOf(root, second).click();
      await expectShowing(root, names, second);
      expect(await scrollOf(credit)).toBe(0);
      await scrollTo(credit, 30);

      await tabOf(root, first).click();
      await expectShowing(root, names, first);
      expect(await scrollOf(debit)).toBe(60);
      await tabOf(root, second).click();
      await expectShowing(root, names, second);
      expect(await scrollOf(credit)).toBe(30);

      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();
      const again = await reopen(page);
      await showFirst(names, again);
      expect(await scrollOf(panelWith(again, await panelId(again, first)))).toBe(0);
      await tabOf(again, second).click();
      await expectShowing(again, names, second);
      expect(await scrollOf(panelWith(again, await panelId(again, second)))).toBe(0);
    });
  }
}
