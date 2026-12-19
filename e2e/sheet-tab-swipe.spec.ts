import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import { animationsSeen, recordSlides } from './animations';
import {
  AMOUNT,
  accountChoice,
  accountSheet,
  closeButton,
  DAY,
  fillHeading,
  headingShowing,
  listedEntry,
  openEntryForm,
  openTwoLineAccountSheet,
  postEntries,
  saveEdit,
  SIDES,
  submit,
  titleField,
  twoLine,
} from './entries';
import { signIn } from './session';
import { LEFT, RIGHT, swipe, tap, type Swipe } from './swipe';
import { selectTab, tabOf, tabpanelOf } from './tabs';
import { PHONE, WIDE, WIDE_BELOW_SPLIT, waitFrames } from './viewport';
import {
  ORIGINAL_TITLE,
  KIT_OF,
  MODES,
  PLACES,
  TWO_LINE,
  accountSheetOnPhone,
  editDialogOnPhone,
  expectShowing,
  firstOf,
  lastOf,
  pickerBelowSplit,
  secondOf,
  showFirst,
  type Draft,
  type Kit,
} from './sheet-tab-places';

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

}

for (const mode of MODES) {
  const kit = KIT_OF[mode];

  test(`switches at the edges of the ratio and the screen edges of a swipe in the Account sheet at 390px in ${mode}, and not one step inside them`, async ({ page }) => {
    const root = await accountSheetOnPhone(kit)(page);
    const panel = tabpanelOf(root);
    const right = PHONE.width - 25;
    const inside = PHONE.width - 24;
    const pairs: readonly (readonly [string, Swipe, Swipe])[] = [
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
    await selectTab(root, 'Debit');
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
