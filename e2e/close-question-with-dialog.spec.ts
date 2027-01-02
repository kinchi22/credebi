import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickScrim, closeDialog, discardDialog, keepEditing } from './dialog';
import {
  DAY,
  entryMenuButton,
  listedEntry,
  memoOf,
  openEditEntry,
  openEntryForm,
  postEntries,
  pressEntryMenuItem,
  SAVE_NAME,
  SAVING_NAME,
  submit,
  TITLE_MAX,
  titled,
  titleField,
  twoLine,
} from './entries';
import {
  addDialog,
  addTemplateButton,
  editTemplateDialog,
  fillTemplate,
  memoField,
  openList,
  OUT_OF_DATE,
  outOfDateNotice,
  pressRowMenu,
  rowMenuButton,
  saveAsDialog,
  SAVE_AS_FREQUENT_ENTRY,
  savedAnnouncement,
  saveTemplates,
  templateRow,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import {
  expectOpenOn,
  fillRule,
  FREQUENT_TAB,
  monthly,
  recurring,
  RECURRING_TAB,
  showTab,
  startOn,
} from './recurring-entries';
import { ENTRIES_PATH, holdServerActions, type ServerActionInterception } from './routes';
import { injectFaults } from './section-faults';
import { countAnnouncements } from './section-states';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE } from './viewport';

const MODE = 'Two-line mode';

const template = (title: string, memo = '') => twoLineTemplate(title, memo, 'Food', 'Cash', '1000');

const pressEscape = (dialog: Locator): Promise<void> => dialog.page().keyboard.press('Escape');

const pressScrim = (dialog: Locator): Promise<void> => clickScrim(dialog.page());

async function askWhileSaving(
  dialog: Locator,
  ask: (dialog: Locator) => Promise<void>,
): Promise<ServerActionInterception> {
  const saving = await holdServerActions(dialog.page(), ENTRIES_PATH);
  await submit(dialog, SAVE_NAME);
  await expect(dialog.getByRole('button', { name: SAVING_NAME, exact: true })).toBeVisible();
  await ask(dialog);
  await expect(discardDialog(dialog.page())).toBeVisible();
  return saving;
}

async function expectBothClosed(dialog: Locator, focused: Locator): Promise<void> {
  await expect(dialog).toBeHidden();
  await expect(discardDialog(dialog.page())).toBeHidden();
  await expect(focused).toBeFocused();
}

async function expectQuestionKeptOverRefusal(dialog: Locator, field: Locator, draft: string): Promise<void> {
  const alert = dialog.locator('[role="alert"]');
  await expect(alert).toBeVisible();
  await expect(discardDialog(dialog.page())).toBeVisible();

  await keepEditing(dialog, field, draft);

  await expect(alert).toBeVisible();
}

async function openEntries(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, MODE);
}

async function postTitled(page: Page): Promise<{ readonly title: string; readonly memo: string }> {
  const title = uniqueTitle('Lunch');
  const memo = memoOf('Lunch memo');
  await postEntries(page, [{ ...titled(title, memo), title }]);
  await page.goto(ENTRIES_PATH);
  return { title, memo };
}

test.describe('a save that succeeds while Discard unsaved changes? is open', () => {
  test('closes Save as frequent entry and the question Close asked, and puts focus on Entry actions', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const { memo } = await postTitled(page);
    const entry = listedEntry(page, memo);
    await pressEntryMenuItem(entry, SAVE_AS_FREQUENT_ENTRY);
    const dialog = saveAsDialog(page);
    await titleField(dialog).fill(uniqueTitle('Weekday lunch'));
    const saving = await askWhileSaving(dialog, closeDialog);

    saving.release();

    await expectBothClosed(dialog, entryMenuButton(entry));
    await expect(savedAnnouncement(page)).toHaveCount(1);
  });

  test('closes Add frequent entry and the question Escape asked, and puts focus on Add', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const added = template(uniqueTitle('Added'));
    const list = await openList(page);
    await addTemplateButton(list).click();
    const dialog = addDialog(page);
    await fillTemplate(dialog, added, MODE);
    const saving = await askWhileSaving(dialog, pressEscape);

    saving.release();

    await expectBothClosed(dialog, addTemplateButton(list));
    await expect(templateRow(list, added.title)).toBeVisible();
  });

  test('closes Edit frequent entry and the question a click on the scrim asked, and puts focus on the row\'s Entry actions', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const title = uniqueTitle('Edited');
    await saveTemplates(page, MODE, [template(title)]);
    const list = await openList(page);
    await pressRowMenu(list, title, 'Edit');
    const dialog = editTemplateDialog(page);
    await memoField(dialog).fill(memoOf('Changed'));
    const saving = await askWhileSaving(dialog, pressScrim);

    saving.release();

    await expectBothClosed(dialog, rowMenuButton(list, title));
  });

  test('closes Edit frequent entry and the question, and puts focus on Add when the template\'s row is no longer shown', async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Moved');
    await startOn(page);
    await saveTemplates(page, MODE, [recurring(title)]);
    await page.setViewportSize(PHONE);
    await page.goto(ENTRIES_PATH);
    const list = await openList(page);
    await showTab(list, FREQUENT_TAB);
    await injectFaults(page, { 'entries.form': 'fail' });
    await pressRowMenu(list, title, 'Edit');
    const dialog = editTemplateDialog(page);
    await fillRule(dialog, monthly('2099-02-15'));
    const announced = await countAnnouncements(page, OUT_OF_DATE);
    const saving = await askWhileSaving(dialog, closeDialog);

    saving.release();

    await expect.poll(announced, { message: 'the refresh after this save failed' }).toBeGreaterThan(0);
    await expect(outOfDateNotice(list)).toBeVisible();
    await expectOpenOn(list, RECURRING_TAB);
    await expectBothClosed(dialog, addTemplateButton(list));
  });

  test('closes Edit entry and the question when the save changes nothing, and puts focus on Entry actions', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const memo = memoOf('Unchanged');
    await postEntries(page, [twoLine({ day: DAY, memo })]);
    await page.goto(ENTRIES_PATH);
    const entry = listedEntry(page, memo);
    const dialog = await openEditEntry(entry);
    await memoField(dialog).fill(`${memo} `);
    const saving = await askWhileSaving(dialog, closeDialog);

    saving.release();

    await expectBothClosed(dialog, entryMenuButton(entry));
  });
});

test.describe('a save that is refused while Discard unsaved changes? is open', () => {
  test('keeps the question over Save as frequent entry, and Keep editing shows the refusal with the input kept', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const taken = uniqueTitle('Taken');
    await saveTemplates(page, MODE, [template(taken)]);
    const { memo } = await postTitled(page);
    await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
    const dialog = saveAsDialog(page);
    await titleField(dialog).fill(taken);
    const saving = await askWhileSaving(dialog, closeDialog);

    saving.release();

    await expectQuestionKeptOverRefusal(dialog, titleField(dialog), taken);
  });

  test('keeps the question over Add frequent entry, and Keep editing shows the refusal with the input kept', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const taken = uniqueTitle('Taken');
    await saveTemplates(page, MODE, [template(taken)]);
    const list = await openList(page);
    await addTemplateButton(list).click();
    const dialog = addDialog(page);
    await fillTemplate(dialog, template(taken), MODE);
    const saving = await askWhileSaving(dialog, pressEscape);

    saving.release();

    await expectQuestionKeptOverRefusal(dialog, titleField(dialog), taken);
  });

  test('keeps the question over Edit frequent entry, and Keep editing shows the refusal with the input kept', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const taken = uniqueTitle('Taken');
    const title = uniqueTitle('Renamed');
    await saveTemplates(page, MODE, [template(taken), template(title)]);
    const list = await openList(page);
    await pressRowMenu(list, title, 'Edit');
    const dialog = editTemplateDialog(page);
    await titleField(dialog).fill(taken);
    const saving = await askWhileSaving(dialog, pressScrim);

    saving.release();

    await expectQuestionKeptOverRefusal(dialog, titleField(dialog), taken);
  });

  test('keeps the question over Edit entry, and Keep editing shows the refusal with the input kept', async ({ page }) => {
    test.slow();
    await openEntries(page);
    const { memo } = await postTitled(page);
    const dialog = await openEditEntry(listedEntry(page, memo));
    const tooLong = 'T'.repeat(TITLE_MAX + 1);
    await titleField(dialog).fill(tooLong);
    const saving = await askWhileSaving(dialog, closeDialog);

    saving.release();

    await expectQuestionKeptOverRefusal(dialog, titleField(dialog), tooLong);
  });
});
