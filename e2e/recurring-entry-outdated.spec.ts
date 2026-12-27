import { expect, test } from '@playwright/test';
import { deleteListed, listedEntry, memoOf, postEntries, titled } from './entries';
import { openList, saveTemplates, uniqueTitle } from './entry-templates';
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

const NOTICE = 'This list could not be updated just now, so it may be out of date.';

for (const retriedOn of TABS) {
  test(`says on either tab that the list may be out of date, and reads it again with Try again on ${retriedOn}`, async ({ page }) => {
    test.slow();
    const [often, rent] = [uniqueTitle('Often'), uniqueTitle('Rent')];
    const memo = memoOf('Rent');
    await startOn(page);
    await saveTemplates(page, 'Two-line mode', [recurring(often)]);
    await saveRecurring(page, recurring(rent), monthly('2026-11-05'));
    await postEntries(page, [titled(rent, memo, '2026-11-05')]);
    await page.goto('/entries');
    const faults = await injectFaults(page, { 'entries.form': 'fail' });
    await deleteListed(listedEntry(page, memo));
    await expect(listedEntry(page, memo)).toHaveCount(0);
    const list = await openList(page);

    for (const tab of [FREQUENT_TAB, RECURRING_TAB] as const) {
      await showTab(list, tab);
      await expect(list.getByRole('alert').filter({ hasText: NOTICE })).toBeVisible();
      await expect(list.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
    }
    await showTab(list, retriedOn);
    await faults.set({});
    await list.getByRole('button', { name: 'Try again', exact: true }).click();

    await expect(list.getByRole('alert').filter({ hasText: NOTICE })).toHaveCount(0);
    await expect(list.locator(':focus')).toHaveCount(1);
    await showTab(list, RECURRING_TAB);
    await expectRowDay(list, rent, 'Nov 5');
  });
}
