import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickScrim, closeDialog, CLOSE_NAME, discardButton, discardDialog } from './dialog';
import { openEditEntry, SAVE_NAME, SAVING_NAME } from './entries';
import { expectEntries, type Listed, openWithThree, rewritten } from './entry-changes';
import { ENTRY_LOG, SURFACES_AND_COLD_VISIT, type Surface } from './entry-surfaces';
import { holdServerActions, holdServerActionsBeyondDeletion, recordServerActionIds } from './routes';

type ChangedEdit = {
  readonly listed: Listed;
  readonly dialog: Locator;
  readonly save: () => Promise<void>;
};

async function changeFirstEntry(page: Page, surface: Surface): Promise<ChangedEdit> {
  const listed = await openWithThree(page, surface);
  const [first] = listed;
  const dialog = await openEditEntry(surface.entry(page, first));
  await dialog.getByLabel('Memo').fill(rewritten(first).memo);
  return {
    listed,
    dialog,
    save: () => dialog.getByRole('button', { name: SAVE_NAME, exact: true }).click(),
  };
}

async function expectClosedOnTheSavedEntry(page: Page, surface: Surface, { listed, dialog }: ChangedEdit): Promise<void> {
  const [first, second, third] = listed;
  await expect(dialog).toBeHidden();
  await expect(discardDialog(page)).toHaveCount(0);
  await expectEntries(page, surface, [rewritten(first), second, third]);
  await expect(surface.entry(page, first)).toHaveCount(0);
}

async function expectStillOpenWithoutAQuestion(page: Page, dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  await expect(discardDialog(page)).toBeHidden();
}

for (const surface of SURFACES_AND_COLD_VISIT) {
  test(`keeps Edit entry open in ${surface.name} after Close, Escape and a click on the scrim once the save has succeeded, until the list has been read again`, async ({ page }) => {
    test.slow();
    const called = recordServerActionIds(page);
    const edit = await changeFirstEntry(page, surface);
    const reading = await holdServerActionsBeyondDeletion(page, surface.path, called());
    await edit.save();
    await expect.poll(reading.heldAWhile).toBe(true);
    await expect(edit.dialog).toBeVisible();

    await edit.dialog.getByRole('button', { name: CLOSE_NAME, exact: true }).click({ force: true });
    await expectStillOpenWithoutAQuestion(page, edit.dialog);
    await page.keyboard.press('Escape');
    await expectStillOpenWithoutAQuestion(page, edit.dialog);
    await clickScrim(page);
    await expectStillOpenWithoutAQuestion(page, edit.dialog);

    reading.release();

    await expectClosedOnTheSavedEntry(page, surface, edit);
  });
}

test('keeps Edit entry open until the list has been read again when Discard is chosen, after the save has succeeded, on a question Close asked while it was saving', async ({ page }) => {
  test.slow();
  const called = recordServerActionIds(page);
  const edit = await changeFirstEntry(page, ENTRY_LOG);
  const reading = await holdServerActionsBeyondDeletion(page, ENTRY_LOG.path, called());
  const saving = await holdServerActions(page, ENTRY_LOG.path);
  await edit.save();
  await expect(edit.dialog.getByRole('button', { name: SAVING_NAME, exact: true })).toBeVisible();
  await closeDialog(edit.dialog);
  await expect(discardDialog(page)).toBeVisible();

  saving.release();
  await expect.poll(reading.heldAWhile).toBe(true);
  await expect(discardDialog(page)).toBeVisible();

  await discardButton(page).click();

  await expect(discardDialog(page)).toBeHidden();
  await expect(edit.dialog).toBeVisible();

  reading.release();

  await expectClosedOnTheSavedEntry(page, ENTRY_LOG, edit);
});
