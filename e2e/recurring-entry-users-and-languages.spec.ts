import { expect, test, type Page } from '@playwright/test';
import { expectVisuallyHidden } from './amount-expressions';
import { fixToday } from './date-presets';
import { entryForm, memoOf, postEntries, titled, titleField } from './entries';
import {
  openList,
  saveTemplates,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import { chooseLanguageAtSettings, documentLanguage, type Language } from './language';
import {
  expectDueCount,
  expectListedRowDay,
  monthly,
  openTab,
  radio,
  recurring,
  RECURRING_TAB,
  repeatNote,
  saveRecurring,
  shownIn,
  startOn,
  TODAY,
  yearly,
} from './recurring-entries';
import { WORDING } from './recurring-wording';
import { expectTabSelected, tabOf, tabpanelOf } from './tabs';

async function openInLanguage(page: Page, language: Language): Promise<void> {
  await chooseLanguageAtSettings(page, language);
  await page.goto('/entries');
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
}

for (const language of ['ko', 'ja'] as const) {
  const wording = WORDING[language];

  test(`names the count, the tabs, the rows and the days in ${language}`, async ({ page }) => {
    test.slow();
    const [missed, today, later] = [uniqueTitle('Missed'), uniqueTitle('Today'), uniqueTitle('Later')];
    await startOn(page);
    await saveRecurring(page, recurring(missed), monthly('2026-11-05'));
    await saveRecurring(page, recurring(today), monthly(TODAY));
    await saveRecurring(page, recurring(later), yearly('2027-03-02'));
    await openInLanguage(page, language);

    const button = page.getByRole('button', { name: wording.counted(2), exact: true });
    await expect(button).toContainText(wording.button);
    await button.click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });
    await expect(list.getByRole('tab')).toHaveText([wording.frequentTab, wording.recurringTab]);
    await expectTabSelected(list, [wording.frequentTab, wording.recurringTab], wording.recurringTab);

    const [overdueDay, todayDay, nextYearDay] = wording.days;
    for (const [title, every, day] of [
      [missed, wording.monthly, overdueDay],
      [today, wording.monthly, todayDay],
      [later, wording.yearly, nextYearDay],
    ] as const) {
      const row = list.getByRole('listitem').filter({ hasText: title });
      await expect(row).toContainText(every);
      await expect(row).toContainText(shownIn(day));
      await expect(row.getByRole('button', { name: wording.actions, exact: true })).toBeVisible();
    }
    await expectVisuallyHidden(list.getByRole('listitem').filter({ hasText: missed }).getByText(wording.overdue, { exact: true }));
    await expectVisuallyHidden(list.getByRole('listitem').filter({ hasText: today }).getByText(wording.today, { exact: true }));
  });

  test(`names the repeat fields in ${language}`, async ({ page }) => {
    test.slow();
    await startOn(page);
    await openInLanguage(page, language);
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });
    await tabOf(list, wording.recurringTab).click();
    await list.getByRole('button', { name: wording.add, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: wording.addTitle, exact: true });
    const choices = async (group: string, names: readonly string[]): Promise<void> => {
      for (const choice of names) await expect(radio(dialog, group, choice)).toBeVisible();
    };

    await choices(wording.repeat, wording.repeats);
    await choices(wording.weekendGroup, wording.weekends);
    const note = repeatNote(dialog, wording.weekendGroup);
    await expect(note).toHaveText(/\S/);
    await dialog.getByLabel(wording.firstDay, { exact: true }).fill('2027-02-28');
    await dialog.getByLabel(wording.firstDay, { exact: true }).press('Tab');
    await choices(wording.monthEndGroup, wording.monthEnds);
    await radio(dialog, wording.repeat, wording.repeats[2]).check();
    await expect(note).toHaveText(/\S/);
  });

  test(`explains the empty Recurring entries tab in ${language}`, async ({ page }) => {
    await startOn(page);
    await openInLanguage(page, language);
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });

    await tabOf(list, wording.recurringTab).click();

    await expectTabSelected(list, [wording.frequentTab, wording.recurringTab], wording.recurringTab);
    await expect(tabpanelOf(list).getByRole('paragraph')).toHaveText(/\S/);
  });

  test(`explains the empty Frequent entries list, with Add and no other button to press first, in ${language}`, async ({ page }) => {
    await startOn(page);
    await openInLanguage(page, language);
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });

    await expect(list.getByRole('tab')).toHaveCount(2);
    await expectTabSelected(list, [wording.frequentTab, wording.recurringTab], wording.frequentTab);
    await expect(tabpanelOf(list).getByRole('paragraph')).toHaveText(/\S/);
    await expect(list.getByRole('button', { name: wording.add, exact: true })).toBeVisible();
    await expect(list.getByRole('button', { name: wording.manage, exact: true })).toHaveCount(0);
  });
}

test('shows a User only their own Recurring entries, and counts only their own Entries', async ({ browser }) => {
  test.slow();
  const title = uniqueTitle('Rent');
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  try {
    await startOn(first);
    await saveRecurring(first, recurring(title), monthly('2026-11-05'));

    await startOn(second);
    await expect(titlesShown(await openTab(second, RECURRING_TAB))).toHaveCount(0);
    await second.keyboard.press('Escape');
    await postEntries(second, [titled(title, memoOf('Another User'), '2026-11-05')]);
    await saveTemplates(second, 'Two-line mode', [recurring(uniqueTitle('Theirs'))]);

    await fixToday(first, TODAY);
    await first.goto('/entries');
    await expect(titleField(entryForm(first))).toBeVisible();
    await expectDueCount(first, 1);
    await expectListedRowDay(first, title, 'Nov 5');
    await expect(titlesShown(await openList(second))).toHaveCount(1);
  } finally {
    await first.context().close();
    await second.context().close();
  }
});
