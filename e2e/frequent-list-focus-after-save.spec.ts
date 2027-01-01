import { expect, test, type Locator } from '@playwright/test';
import {
  addTemplateButton,
  editTemplateDialog,
  openList,
  OUT_OF_DATE,
  outOfDateNotice,
  pressRowMenu,
  saveTemplates,
  uniqueTitle,
} from './entry-templates';
import { submit } from './entries';
import {
  expectOpenOn,
  fillRule,
  FREQUENT_TAB,
  monthly,
  radio,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
  type TabName,
} from './recurring-entries';
import { injectFaults } from './section-faults';
import { countAnnouncements } from './section-states';
import { PHONE } from './viewport';

async function saveAndExpectAddFocused(list: Locator, title: string, landsOn: TabName, change: (dialog: Locator) => Promise<void>): Promise<void> {
  await pressRowMenu(list, title, 'Edit');
  const dialog = editTemplateDialog(list.page());
  await expect(dialog).toBeVisible();
  await change(dialog);
  const announced = await countAnnouncements(list.page(), OUT_OF_DATE);

  await submit(dialog, 'Save');

  await expect(dialog).toBeHidden();
  await expect.poll(announced, { message: 'the refresh after this save failed' }).toBeGreaterThan(0);
  await expect(outOfDateNotice(list)).toBeVisible();
  await expectOpenOn(list, landsOn);
  await expect(addTemplateButton(list)).toBeFocused();
}

test('puts the focus on Add below wide when a save moves a row to the other tab and the list cannot be read again', async ({ page }) => {
  test.slow();
  const [often, rent] = [uniqueTitle('Often'), uniqueTitle('Rent')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(often)]);
  await saveRecurring(page, recurring(rent), monthly('2099-01-15'));
  await page.setViewportSize(PHONE);
  await page.goto('/entries');
  const list = await openList(page);
  await showTab(list, FREQUENT_TAB);
  await injectFaults(page, { 'entries.form': 'fail' });

  await test.step('from Frequent entries to Recurring entries', async () => {
    await saveAndExpectAddFocused(list, often, RECURRING_TAB, (dialog) => fillRule(dialog, monthly('2099-02-15')));
  });

  await test.step('from Recurring entries to Frequent entries', async () => {
    await showTab(list, RECURRING_TAB);
    await saveAndExpectAddFocused(list, rent, FREQUENT_TAB, (dialog) => radio(dialog, 'Repeat', 'Does not repeat').check());
  });
});
