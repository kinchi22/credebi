import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickScrim, closeDialog, CLOSE_NAME, discardButton, discardDialog, keepEditing } from './dialog';
import { openEditEntry, SAVE_NAME, SAVING_NAME, submit } from './entries';
import { EDITING, expectCurrent, type Listed, openWithThree, rewritten } from './entry-changes';
import { SURFACES_AND_COLD_VISIT, type Surface } from './entry-surfaces';
import { memoField } from './entry-templates';
import { holdServerActions, holdServerActionsBeyondDeletion, recordServerActionIds } from './routes';

type ChangedEdit = {
  readonly listed: Listed;
  readonly dialog: Locator;
};

async function changeFirstEntry(page: Page, surface: Surface): Promise<ChangedEdit> {
  const listed = await openWithThree(page, surface);
  const [first] = listed;
  const dialog = await openEditEntry(surface.entry(page, first));
  await memoField(dialog).fill(rewritten(first).memo);
  return { listed, dialog };
}

async function expectClosedOnTheSavedEntry(page: Page, surface: Surface, { listed, dialog }: ChangedEdit): Promise<void> {
  await expect(dialog).toBeHidden();
  await expect(discardDialog(page)).toHaveCount(0);
  await expectCurrent(page, surface, EDITING, listed);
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
    await submit(edit.dialog, SAVE_NAME);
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

  test(`asks on Escape, a click on the scrim and Close while Edit entry is saving in ${surface.name}, and keeps it open on Discard after the save has succeeded until the list has been read again`, async ({ page }) => {
    test.slow();
    const called = recordServerActionIds(page);
    const edit = await changeFirstEntry(page, surface);
    const [first] = edit.listed;
    const reading = await holdServerActionsBeyondDeletion(page, surface.path, called());
    const saving = await holdServerActions(page, surface.path);
    await submit(edit.dialog, SAVE_NAME);
    await expect(edit.dialog.getByRole('button', { name: SAVING_NAME, exact: true })).toBeVisible();

    await page.keyboard.press('Escape');
    await keepEditing(edit.dialog, memoField(edit.dialog), rewritten(first).memo);
    await clickScrim(page);
    await keepEditing(edit.dialog, memoField(edit.dialog), rewritten(first).memo);
    await closeDialog(edit.dialog);
    await expect(discardDialog(page)).toBeVisible();

    saving.release();
    await expect.poll(reading.heldAWhile).toBe(true);
    await expect(discardDialog(page)).toBeVisible();

    await discardButton(page).click();

    await expect(discardDialog(page)).toBeHidden();
    await expect(edit.dialog).toBeVisible();

    reading.release();

    await expectClosedOnTheSavedEntry(page, surface, edit);
  });
}
