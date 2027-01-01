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
  ADD_ENTRY_NAME,
  SAVE_NAME,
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
  REPRESENTATIVE_KIT,
  accountSheetOnPhone,
  editDialogOnPhone,
  expectShowing,
  pickerBelowSplit,
  type Draft,
  type Kit,
} from './sheet-tab-places';
import { swipeCases } from './sheet-tab-swipe-cases';

for (const place of PLACES) {
  for (const { title, run } of swipeCases(place)) test(title, run);
}

const { mode: representativeMode } = REPRESENTATIVE_KIT;

test(`switches at the edges of the ratio and the screen edges of a swipe in the Account sheet at 390px in ${representativeMode}, and not one step inside them`, async ({ page }) => {
  const root = await accountSheetOnPhone(REPRESENTATIVE_KIT)(page);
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

for (const mode of MODES) {
  const kit = KIT_OF[mode];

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
  readonly submitName: typeof ADD_ENTRY_NAME | typeof SAVE_NAME;
  readonly prepare: (page: Page, kit: Kit) => Promise<{ scope: Locator; anchor: (other: Page) => Promise<void> }>;
  readonly commit: (scope: Locator) => Promise<void>;
};

const CONTEXTS: Readonly<Record<'entry form' | 'Edit entry', ContextKit>> = {
  'entry form': {
    fresh: true,
    submitName: ADD_ENTRY_NAME,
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
    submitName: SAVE_NAME,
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
  const form = await pickerBelowSplit(REPRESENTATIVE_KIT)(page);

  await accountChoice(form, 'Debit', 'Food').check();
  await expectShowing(form, SIDES, 'Credit');
  await swipe(tabpanelOf(form), { dx: RIGHT });
  await expectShowing(form, SIDES, 'Debit');
  await expect(accountChoice(form, 'Debit', 'Food')).toBeChecked();
});

test(`ignores a swipe on either Side of the Account picker at 1280px in ${representativeMode}, where both Sides show side by side, and slides nothing, while the same swipe switches at 1024px`, async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(WIDE);
  const form = await openEntryForm(page, representativeMode);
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
