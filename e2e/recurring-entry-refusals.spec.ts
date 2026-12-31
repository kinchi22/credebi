import { expect, test, type Locator, type Page } from '@playwright/test';
import { closeDiscarding } from './dialog';
import { submit } from './entries';
import {
  CHOOSE_ANOTHER,
  expectRefusedTemplate,
  fillTemplate,
  saveTemplates,
  TEMPLATE_LIMIT,
  TITLE_TAKEN,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import {
  fillRule,
  FREQUENT_TAB,
  monthly,
  openAddOn,
  openTab,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  startOn,
  type TabName,
} from './recurring-entries';

async function expectRefusedOn(page: Page, tab: TabName, title: string): Promise<Locator> {
  const dialog = await openAddOn(page, tab);
  await fillTemplate(dialog, recurring(title), 'Two-line mode');
  if (tab === RECURRING_TAB) await fillRule(dialog, monthly('2026-12-15'));
  await submit(dialog, 'Save');
  await expectRefusedTemplate(dialog);
  return dialog;
}

test('refuses a Title that either kind already uses, ignoring case and surrounding spaces', async ({ page }) => {
  test.slow();
  const [often, repeating] = [uniqueTitle('Often'), uniqueTitle('Repeating')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(often)]);
  await saveRecurring(page, recurring(repeating), monthly('2026-12-15'));

  for (const [tab, title] of [
    [RECURRING_TAB, `  ${often.toUpperCase()} `],
    [FREQUENT_TAB, repeating.toLowerCase()],
  ] as const) {
    const dialog = await expectRefusedOn(page, tab, title);
    await expect(dialog.getByRole('alert')).toContainText(TITLE_TAKEN);
    await expect(dialog.getByRole('alert')).toContainText('Description');
    await expect(dialog.getByRole('alert')).toContainText(CHOOSE_ANOTHER);
    await closeDiscarding(dialog);
  }

  await expect(titlesShown(await openTab(page, FREQUENT_TAB))).toHaveCount(1);
  await expect(titlesShown(await openTab(page, RECURRING_TAB))).toHaveCount(1);
});

test('refuses a 51st frequent entry counting both kinds, naming the limit', async ({ page }) => {
  test.setTimeout(300_000);
  await startOn(page);
  await saveRecurring(page, recurring(uniqueTitle('Repeating')), monthly('2026-12-15'));
  await saveTemplates(
    page,
    'Two-line mode',
    Array.from({ length: TEMPLATE_LIMIT - 1 }, (_, index) => recurring(uniqueTitle(`Limit ${String(index)}`))),
  );

  for (const tab of [RECURRING_TAB, FREQUENT_TAB] as const) {
    const dialog = await expectRefusedOn(page, tab, uniqueTitle('One too many'));
    await expect(dialog.getByRole('alert')).toContainText(String(TEMPLATE_LIMIT));
    await closeDiscarding(dialog);
  }
});
