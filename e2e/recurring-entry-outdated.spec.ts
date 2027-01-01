import { expect, test } from '@playwright/test';
import { deleteListed, listedEntry, memoOf, postEntries, titled } from './entries';
import { addTemplateButton, listTryAgain, openList, outOfDateNotice, saveTemplates, uniqueTitle } from './entry-templates';
import { ENTRY_LOG } from './entry-surfaces';
import {
  expectRowDay,
  FREQUENT_TAB,
  monthly,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
  TABS,
} from './recurring-entries';
import { injectFaults } from './section-faults';

for (const retriedOn of TABS) {
  test(`says on either tab that the list may be out of date, and reads it again with Try again on ${retriedOn}`, async ({ page }) => {
    test.slow();
    const [often, rent] = [uniqueTitle('Often'), uniqueTitle('Rent')];
    const memo = memoOf('Rent');
    await startOn(page);
    await saveTemplates(page, 'Two-line mode', [recurring(often)]);
    await saveRecurring(page, recurring(rent), monthly('2026-11-05'));
    await postEntries(page, [titled(rent, memo, '2026-11-05')]);
    await ENTRY_LOG.open(page);
    const faults = await injectFaults(page, { 'entries.form': 'fail' });
    await deleteListed(listedEntry(page, memo));
    await expect(listedEntry(page, memo)).toHaveCount(0);
    const list = await openList(page);

    for (const tab of [FREQUENT_TAB, RECURRING_TAB] as const) {
      await showTab(list, tab);
      await expect(outOfDateNotice(list)).toBeVisible();
      await expect(listTryAgain(list)).toBeVisible();
    }
    await showTab(list, retriedOn);
    await faults.set({});
    await listTryAgain(list).click();

    await expect(outOfDateNotice(list)).toHaveCount(0);
    await expect(addTemplateButton(list)).toBeFocused();
    await showTab(list, RECURRING_TAB);
    await expectRowDay(list, rent, 'Nov 5');
  });
}
