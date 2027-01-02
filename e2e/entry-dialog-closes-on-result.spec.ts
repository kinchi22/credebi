import { expect, test, type Locator, type Page } from '@playwright/test';
import { pressEscapeRepeatedly } from './dialog';
import {
  deleteButton,
  DELETING_NAME,
  entryMenuButton,
  openDelete,
  openEditEntry,
  SAVE_NAME,
  SAVING_NAME,
  titleField,
} from './entries';
import { expectEntries, type Listed, openWithThree, relabelled, rewritten } from './entry-changes';
import { SURFACES_AND_COLD_VISIT, type Surface } from './entry-surfaces';
import { changedCount, saveButton, selectAndEdit, setText } from './edit-selected-entries';
import {
  abortEveryReadAfterTheChange,
  holdServerActionsBeyondDeletion,
  recordServerActionIds,
  watchServerActions,
  type WatchedServerActions,
} from './routes';
import { entriesNotLoaded } from './section-states';
import {
  bulkDelete,
  bulkDeleteDialog,
  expectSelectionOutcome,
  selectByMemo,
  TWO_ENTRIES_DELETED,
} from './select-entries';

const TYPED_AFTER_REOPENING = 'Typed after reopening';

type Opened = {
  readonly dialog: Locator;
  readonly confirm: Locator;
  readonly expectSaved: (actions: WatchedServerActions) => Promise<void>;
};

type EntryDialog = {
  readonly name: string;
  readonly busy: string;
  readonly keepsItsRowOnFailedRead?: true;
  readonly selectionOutcome?: string | RegExp;
  readonly open: (page: Page, surface: Surface, listed: Listed) => Promise<Opened>;
};

async function expectReopenedToStayOpen(
  reopened: Locator,
  field: Locator,
  saved: string,
  actions: WatchedServerActions,
): Promise<void> {
  await expect(field).toHaveValue(saved);
  await field.fill(TYPED_AFTER_REOPENING);
  await expect.poll(actions.quiet).toBe(true);
  await expect(reopened).toBeVisible();
  await expect(field).toHaveValue(TYPED_AFTER_REOPENING);
}

const EDITING: EntryDialog = {
  name: 'Edit entry',
  busy: SAVING_NAME,
  keepsItsRowOnFailedRead: true,
  open: async (page, surface, listed) => {
    const [first, second, third] = listed;
    const saved = rewritten(first);
    const dialog = await openEditEntry(surface.entry(page, first));
    await dialog.getByLabel('Memo').fill(saved.memo);
    return {
      dialog,
      confirm: dialog.getByRole('button', { name: SAVE_NAME, exact: true }),
      expectSaved: async (actions) => {
        await expectEntries(page, surface, [saved, second, third]);
        await expect(surface.entry(page, first)).toHaveCount(0);
        const reopened = await openEditEntry(surface.entry(page, saved));
        await expectReopenedToStayOpen(reopened, reopened.getByLabel('Memo'), saved.memo, actions);
      },
    };
  },
};

const DELETING_ONE: EntryDialog = {
  name: 'Delete entry',
  busy: DELETING_NAME,
  keepsItsRowOnFailedRead: true,
  open: async (page, surface, listed) => {
    const [first, second, third] = listed;
    const dialog = await openDelete(surface.entry(page, first));
    return {
      dialog,
      confirm: deleteButton(dialog),
      expectSaved: async () => {
        await expectEntries(page, surface, [second, third]);
        await expect(surface.entry(page, first)).toHaveCount(0);
      },
    };
  },
};

const EDITING_SELECTED: EntryDialog = {
  name: 'Edit entries',
  busy: SAVING_NAME,
  selectionOutcome: changedCount(2),
  open: async (page, surface, [first, second]) => {
    const title = relabelled(first.title ?? '', 'Renamed');
    const dialog = await selectAndEdit(page, surface, [first, second]);
    await setText(dialog, 'description', title);
    return {
      dialog,
      confirm: saveButton(dialog),
      expectSaved: async (actions) => {
        await expect(surface.entry(page, first)).toContainText(title);
        await expect(surface.entry(page, second)).toContainText(title);
        await expectSelectionOutcome(page, surface, changedCount(2));
        const reopened = await openEditEntry(surface.entry(page, first));
        await expectReopenedToStayOpen(reopened, titleField(reopened), title, actions);
      },
    };
  },
};

const DELETING_SELECTED: EntryDialog = {
  name: 'Delete <n> entries?',
  busy: DELETING_NAME,
  selectionOutcome: TWO_ENTRIES_DELETED,
  open: async (page, surface, [first, second, third]) => {
    await selectByMemo(page, surface, [first, second]);
    await bulkDelete(page, 2).click();
    const dialog = bulkDeleteDialog(page, 2);
    return {
      dialog,
      confirm: deleteButton(dialog),
      expectSaved: async () => {
        await expectEntries(page, surface, [third]);
        await expectSelectionOutcome(page, surface, TWO_ENTRIES_DELETED);
      },
    };
  },
};

const DIALOGS: readonly EntryDialog[] = [EDITING, DELETING_ONE, EDITING_SELECTED, DELETING_SELECTED];

for (const surface of SURFACES_AND_COLD_VISIT) {
  for (const entryDialog of DIALOGS) {
    test.describe(`${entryDialog.name} in ${surface.name}`, () => {
      test('stays open and busy until the list has been read again, then closes on the saved result', async ({ page }) => {
        test.slow();
        const called = recordServerActionIds(page);
        const listed = await openWithThree(page, surface);
        const { dialog, confirm, expectSaved } = await entryDialog.open(page, surface, listed);
        const held = await holdServerActionsBeyondDeletion(page, surface.path, called());
        const actions = watchServerActions(page, surface.path);

        await confirm.click();

        await expect.poll(held.heldAWhile).toBe(true);
        const busy = dialog.getByRole('button', { name: entryDialog.busy, exact: true });
        await expect(dialog).toBeVisible();
        await expect(busy).toBeDisabled();
        await pressEscapeRepeatedly(page);
        await expect(dialog).toBeVisible();
        await expect(busy).toBeDisabled();

        held.release();

        await expect(dialog).toBeHidden();
        await expectSaved(actions);
      });

      test('closes, and the list says it could not be read, when the read after the change fails', async ({ page }) => {
        test.slow();
        const listed = await openWithThree(page, surface);
        const { dialog, confirm } = await entryDialog.open(page, surface, listed);
        await abortEveryReadAfterTheChange(page, surface.path);

        await confirm.click();

        await expect(dialog).toBeHidden();
        await expect(entriesNotLoaded(page)).toBeVisible();
        await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
        if (entryDialog.keepsItsRowOnFailedRead === true) {
          await expect(entryMenuButton(surface.entry(page, listed[0]))).toBeFocused();
        }
        if (entryDialog.selectionOutcome !== undefined) {
          await expectSelectionOutcome(page, surface, entryDialog.selectionOutcome);
        }
      });
    });
  }
}
