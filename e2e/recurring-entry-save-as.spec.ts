import { expect, test } from '@playwright/test';
import { shownDay } from './day-input';
import { listedEntry, memoOf, postEntries, pressEntryMenuItem, submit, titled } from './entries';
import { openList, SAVE_AS_FREQUENT_ENTRY, saveAsDialog, titlesShown, uniqueTitle } from './entry-templates';
import {
  expectOpenOn,
  expectRowDay,
  firstDayField,
  radio,
  RECURRING_TAB,
  showTab,
  startOn,
} from './recurring-entries';

test('saves an Entry as a repeating frequent entry from its row, starting from its day, which that Entry already enters', async ({ page }) => {
  test.slow();
  const title = uniqueTitle('Gym');
  const memo = memoOf('Gym');
  await startOn(page);
  await postEntries(page, [titled(title, memo, '2026-11-20')]);
  await page.goto('/entries');
  await pressEntryMenuItem(listedEntry(page, memo), SAVE_AS_FREQUENT_ENTRY);
  const dialog = saveAsDialog(page);

  await expect(radio(dialog, 'Repeat', 'Does not repeat')).toBeChecked();
  await expect(firstDayField(dialog)).toBeHidden();
  await radio(dialog, 'Repeat', 'Every month').check();
  await expect(firstDayField(dialog)).toHaveValue(shownDay('2026-11-20'));
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await page.goto('/entries');
  const list = await openList(page);
  await showTab(list, RECURRING_TAB);
  await expectOpenOn(list, RECURRING_TAB);
  await expect(titlesShown(list)).toContainText([title]);
  await expectRowDay(list, title, 'Dec 20');
});
