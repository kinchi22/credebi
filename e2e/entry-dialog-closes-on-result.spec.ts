import { expect, test, type Locator, type Page } from '@playwright/test';
import { deleteButton, openDelete, openEditEntry, SAVE_NAME, TITLE_NAME, titleField, type Heading } from './entries';
import { expectEntries, type Listed, openWithThree, relabelled } from './entry-changes';
import { ENTRY_LOG, ENTRY_SEARCH_COLD_VISIT, ENTRY_SEARCH_QUERIED, type Surface } from './entry-surfaces';
import { saveButton, selectAndEdit, setText } from './edit-selected-entries';
import { abortEveryReadAfterTheChange, holdServerActionsBeyondDeletion, recordServerActionIds } from './routes';
import { entriesNotLoaded, statusSaying } from './section-states';
import { bulkDelete, bulkDeleteDialog, selectByMemo, sheet } from './select-entries';

const SURFACES_AND_COLD_VISIT: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH_QUERIED, ENTRY_SEARCH_COLD_VISIT];

const SAVING = 'Saving...';

const DELETING = 'Deleting...';

type Opened = {
  readonly dialog: Locator;
  readonly confirm: Locator;
  readonly expectSaved: () => Promise<void>;
};

type Change = {
  readonly name: string;
  readonly busy: string;
  readonly open: (page: Page, surface: Surface, listed: Listed) => Promise<Opened>;
};

const rewrittenMemo = (heading: Heading): Heading => ({ ...heading, memo: relabelled(heading.memo, 'Rewritten') });

async function expectSelectionDone(page: Page, surface: Surface, announcement: string): Promise<void> {
  await expect(sheet(page)).toHaveCount(0);
  await expect(statusSaying(page, announcement)).toHaveCount(1);
  await expect(surface.heading(page)).toBeFocused();
}

const EDITING: Change = {
  name: 'Edit entry',
  busy: SAVING,
  open: async (page, surface, listed) => {
    const [first, second, third] = listed;
    const saved = rewrittenMemo(first);
    const dialog = await openEditEntry(surface.entry(page, first));
    await dialog.getByLabel('Memo').fill(saved.memo);
    return {
      dialog,
      confirm: dialog.getByRole('button', { name: SAVE_NAME, exact: true }),
      expectSaved: async () => {
        await expectEntries(page, surface, [saved, second, third]);
        await expect(surface.entry(page, first)).toHaveCount(0);
        const reopened = await openEditEntry(surface.entry(page, saved));
        await expect(reopened.getByLabel('Memo')).toHaveValue(saved.memo);
        await expect(reopened).toBeVisible();
      },
    };
  },
};

const DELETING_ONE: Change = {
  name: 'Delete entry',
  busy: DELETING,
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

const EDITING_SELECTED: Change = {
  name: 'Edit entries',
  busy: SAVING,
  open: async (page, surface, [first, second]) => {
    const title = relabelled(first.title ?? '', 'Renamed');
    const dialog = await selectAndEdit(page, surface, [first, second]);
    await setText(dialog, 'description', title);
    return {
      dialog,
      confirm: saveButton(dialog),
      expectSaved: async () => {
        await expect(surface.entry(page, first)).toContainText(title);
        await expect(surface.entry(page, second)).toContainText(title);
        await expectSelectionDone(page, surface, '2 entries changed.');
        const reopened = await openEditEntry(surface.entry(page, first));
        await expect(titleField(reopened, TITLE_NAME)).toHaveValue(title);
        await expect(reopened).toBeVisible();
      },
    };
  },
};

const DELETING_SELECTED: Change = {
  name: 'Delete <n> entries?',
  busy: DELETING,
  open: async (page, surface, [first, second, third]) => {
    await selectByMemo(page, surface, [first, second]);
    await bulkDelete(page, 2).click();
    const dialog = bulkDeleteDialog(page, 2);
    return {
      dialog,
      confirm: deleteButton(dialog),
      expectSaved: async () => {
        await expectEntries(page, surface, [third]);
        await expectSelectionDone(page, surface, '2 entries deleted.');
      },
    };
  },
};

const CHANGES: readonly Change[] = [EDITING, DELETING_ONE, EDITING_SELECTED, DELETING_SELECTED];

for (const surface of SURFACES_AND_COLD_VISIT) {
  for (const change of CHANGES) {
    test.describe(`${change.name} in ${surface.name}`, () => {
      test('stays open and busy until the list has been read again, then closes on the saved result', async ({ page }) => {
        test.slow();
        const called = recordServerActionIds(page);
        const listed = await openWithThree(page, surface);
        const { dialog, confirm, expectSaved } = await change.open(page, surface, listed);
        const held = await holdServerActionsBeyondDeletion(page, surface.path, called());

        await confirm.click();

        await expect.poll(held.settled).toBe(true);
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('button', { name: change.busy, exact: true })).toBeDisabled();

        held.release();

        await expect(dialog).toBeHidden();
        await expectSaved();
      });

      test('closes, and the list says it could not be read, when the read after the change fails', async ({ page }) => {
        test.slow();
        const listed = await openWithThree(page, surface);
        const { dialog, confirm } = await change.open(page, surface, listed);
        await abortEveryReadAfterTheChange(page, surface.path);

        await confirm.click();

        await expect(dialog).toBeHidden();
        await expect(entriesNotLoaded(page)).toBeVisible();
        await expect(surface.showMore(page)).toHaveAccessibleName(/try again/i);
      });
    });
  }
}
