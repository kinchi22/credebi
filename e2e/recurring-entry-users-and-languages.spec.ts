import { expect, test, type Page } from '@playwright/test';
import { expectVisuallyHidden } from './amount-expressions';
import { fixToday } from './date-presets';
import { entryForm, memoOf, postEntries, titled, titleField } from './entries';
import { openList, saveTemplates, titlesShown, uniqueTitle } from './entry-templates';
import { chooseLanguageAtSettings, type Language } from './language';
import {
  expectDueCount,
  expectListedRowDay,
  monthly,
  openTab,
  radio,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  shownIn,
  startOn,
  TODAY,
  yearly,
} from './recurring-entries';
import { expectTabSelected, tabOf } from './tabs';

type Wording = {
  readonly button: string;
  readonly counted: string;
  readonly frequentTab: string;
  readonly recurringTab: string;
  readonly monthly: string;
  readonly yearly: string;
  readonly days: readonly [overdue: string, today: string, nextYear: string];
  readonly overdue: string;
  readonly today: string;
  readonly add: string;
  readonly addTitle: string;
  readonly repeat: string;
  readonly repeats: readonly [string, string, string];
  readonly firstDay: string;
  readonly weekendGroup: string;
  readonly weekends: readonly [string, string, string];
  readonly monthEndGroup: string;
  readonly monthEnds: readonly [string, string];
  readonly monthHint: string;
  readonly yearHint: string;
  readonly actions: string;
  readonly manage: string;
  readonly emptyRecurring: string;
};

const WORDING: Readonly<Record<Exclude<Language, 'en'>, Wording>> = {
  ko: {
    button: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798',
    counted: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798, \uB4F1\uB85D\uD560 \uAC70\uB798 2\uAC74',
    frequentTab: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798',
    recurringTab: '\uBC18\uBCF5 \uAC70\uB798',
    monthly: '\uB9E4\uC6D4',
    yearly: '\uB9E4\uB144',
    days: ['11\uC6D4 5\uC77C', '12\uC6D4 10\uC77C', '2027\uB144 3\uC6D4 2\uC77C'],
    overdue: '\uC9C0\uB0A8',
    today: '\uC624\uB298',
    add: '\uCD94\uAC00',
    addTitle: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798 \uCD94\uAC00',
    repeat: '\uBC18\uBCF5',
    repeats: ['\uBC18\uBCF5 \uC548 \uD568', '\uB9E4\uC6D4', '\uB9E4\uB144'],
    firstDay: '\uCCAB \uB0A0\uC9DC',
    weekendGroup: '\uC8FC\uB9D0\uC774\uBA74',
    weekends: ['\uADF8\uB300\uB85C', '\uC804 \uD3C9\uC77C', '\uB2E4\uC74C \uD3C9\uC77C'],
    monthEndGroup: '\uC6D4\uB9D0',
    monthEnds: ['\uAC19\uC740 \uB0A0\uC9DC', '\uB9E4\uC6D4 \uB9D0\uC77C'],
    monthHint: '\uB0B4\uC6A9\uC774 \uAC19\uC740 \uAC70\uB798\uAC00 \uC788\uC73C\uBA74 \uADF8 \uB2EC \uAC70\uB798\uB85C \uBD05\uB2C8\uB2E4.',
    yearHint: '\uB0B4\uC6A9\uC774 \uAC19\uC740 \uAC70\uB798\uAC00 \uC788\uC73C\uBA74 \uADF8 \uD574 \uAC70\uB798\uB85C \uBD05\uB2C8\uB2E4.',
    actions: '\uAC70\uB798 \uC791\uC5C5',
    manage: '\uAD00\uB9AC',
    emptyRecurring: '\uB9E4\uC6D4 \uB610\uB294 \uB9E4\uB144 \uB0B4\uAC70\uB098 \uBC1B\uB294 \uAC70\uB798\uB97C \uC5EC\uAE30\uC5D0 \uBCF4\uAD00\uD558\uC138\uC694. \uCD94\uAC00\uB97C \uB204\uB974\uAC70\uB098, \uAC70\uB798\uC758 \uBA54\uB274\uC5D0\uC11C \uC790\uC8FC \uC4F0\uB294 \uAC70\uB798\uB85C \uC800\uC7A5\uD55C \uB4A4 \uBC18\uBCF5\uD558\uB3C4\uB85D \uC124\uC815\uD558\uC138\uC694.',
  },
  ja: {
    button: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057',
    counted: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057\u3001\u672A\u5165\u529B 2\u4EF6',
    frequentTab: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33',
    recurringTab: '\u7E70\u308A\u8FD4\u3057\u4ED5\u8A33',
    monthly: '\u6BCE\u6708',
    yearly: '\u6BCE\u5E74',
    days: ['11\u67085\u65E5', '12\u670810\u65E5', '2027\u5E743\u67082\u65E5'],
    overdue: '\u671F\u9650\u8D85\u904E',
    today: '\u4ECA\u65E5',
    add: '\u8FFD\u52A0',
    addTitle: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33\u3092\u8FFD\u52A0',
    repeat: '\u7E70\u308A\u8FD4\u3057',
    repeats: ['\u7E70\u308A\u8FD4\u3055\u306A\u3044', '\u6BCE\u6708', '\u6BCE\u5E74'],
    firstDay: '\u6700\u521D\u306E\u65E5\u4ED8',
    weekendGroup: '\u9031\u672B\u306E\u5834\u5408',
    weekends: ['\u305D\u306E\u307E\u307E', '\u524D\u306E\u5E73\u65E5', '\u6B21\u306E\u5E73\u65E5'],
    monthEndGroup: '\u6708\u672B',
    monthEnds: ['\u540C\u3058\u65E5', '\u6708\u306E\u672B\u65E5'],
    monthHint: '\u540C\u3058\u6458\u8981\u306E\u4ED5\u8A33\u304C\u3042\u308C\u3070\u3001\u305D\u306E\u6708\u306E\u5206\u3068\u307F\u306A\u3057\u307E\u3059\u3002',
    yearHint: '\u540C\u3058\u6458\u8981\u306E\u4ED5\u8A33\u304C\u3042\u308C\u3070\u3001\u305D\u306E\u5E74\u306E\u5206\u3068\u307F\u306A\u3057\u307E\u3059\u3002',
    actions: '\u4ED5\u8A33\u306E\u64CD\u4F5C',
    manage: '\u7BA1\u7406',
    emptyRecurring: '\u6BCE\u6708\u307E\u305F\u306F\u6BCE\u5E74\u652F\u6255\u3063\u305F\u308A\u53D7\u3051\u53D6\u3063\u305F\u308A\u3059\u308B\u3082\u306E\u3092\u3053\u3053\u306B\u4FDD\u5B58\u3067\u304D\u307E\u3059\u3002\u300C\u8FFD\u52A0\u300D\u3092\u62BC\u3059\u304B\u3001\u4ED5\u8A33\u306E\u30E1\u30CB\u30E5\u30FC\u304B\u3089\u300C\u3088\u304F\u4F7F\u3046\u4ED5\u8A33\u3068\u3057\u3066\u4FDD\u5B58\u300D\u3092\u9078\u3093\u3067\u3001\u7E70\u308A\u8FD4\u3057\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002',
  },
};

async function openInLanguage(page: Page, language: Language): Promise<void> {
  await chooseLanguageAtSettings(page, language);
  await page.goto('/entries');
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

    const button = page.getByRole('button', { name: wording.counted, exact: true });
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

  test(`names the repeat fields and the line about the Title in ${language}`, async ({ page }) => {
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
    await expect(dialog.getByText(wording.monthHint, { exact: true })).toBeVisible();
    await dialog.getByLabel(wording.firstDay, { exact: true }).fill('2027-02-28');
    await dialog.getByLabel(wording.firstDay, { exact: true }).press('Tab');
    await choices(wording.monthEndGroup, wording.monthEnds);
    await radio(dialog, wording.repeat, wording.repeats[2]).check();
    await expect(dialog.getByText(wording.yearHint, { exact: true })).toBeVisible();
  });

  test(`explains the empty Recurring entries tab in ${language}`, async ({ page }) => {
    await startOn(page);
    await openInLanguage(page, language);
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });

    await tabOf(list, wording.recurringTab).click();

    await expect(list.getByText(wording.emptyRecurring, { exact: true })).toBeVisible();
  });

  test(`offers Add in the empty Frequent entries list with no other button to press first in ${language}`, async ({ page }) => {
    await startOn(page);
    await openInLanguage(page, language);
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });

    await expect(list.getByRole('tab')).toHaveCount(2);
    await expect(list.getByRole('button', { name: wording.add, exact: true })).toBeVisible();
    await expect(list).not.toContainText(wording.manage);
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
