import { expect, test, type Page } from '@playwright/test';
import { activeUntil, BOOKS_OPEN, bottom, openAdd } from './accounts';
import { reportDate, reportDateForm, reportDatePickerButton } from './assets-and-liabilities';
import { gridMonth } from './assets-and-liabilities-trend';
import { AHEAD_OF_THE_SERVER, fixToday } from './date-presets';
import { DAY_FIELDS } from './day-fields';
import { chooseDate, chooseDateOf, frameOf, shownDay } from './day-input';
import {
  dayCell,
  dayPicker,
  expectPickerClosed,
  expectPickerOn,
  expectTodayAsWideAsTheGrid,
  expectTodayStaysThroughMonths,
  expectTodayUnderTheDays,
  expectWhollyInViewport,
  LANGUAGES,
  monthHeading,
  nextMonth,
  openPicker,
  openReport,
  pickerSheet,
  previousMonth,
  REPORT_WITHOUT_QUERY,
  TODAY,
  todayButton,
} from './day-picker';
import { fillTwoLineEntry, openEntryForm, twoLine } from './entries';
import { chooseLanguageAtSettings, documentLanguage } from './language';
import { firstDayField, openAddOn, RECURRING_TAB } from './recurring-entries';
import { ASSETS_AND_LIABILITIES_PATH, holdServerActions, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { expectWithinPhone, PHONE, viewportOf, waitFrames, WIDE } from './viewport';

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.setViewportSize(WIDE);
});

const TODAY_DIGITS = shownDay(TODAY);

const TODAY_LABELS = { en: 'Today', ko: '\uC624\uB298', ja: '\u4ECA\u65E5' } as const;

const BEHIND_THE_SERVER = 'Pacific/Pago_Pago';

const MONTHS_UP_TO_SIX_WEEKS = ['2026/02', '2026/03', '2026/04', '2026/05', '2026/06', '2026/07', '2026/08'] as const;

const MOVEMENT_KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Shift+PageUp',
  'Shift+PageDown',
] as const;

async function expectTodayChosen(page: Page): Promise<void> {
  await expectPickerClosed(page);
  await expect(reportDate(page)).toHaveValue(TODAY_DIGITS);
  await expect(chooseDate(reportDateForm(page))).toBeFocused();
  await expect(page).toHaveURL(REPORT_WITHOUT_QUERY);
}

for (const [from, held, step, presses] of [
  ['a field holding a day in a past month', '20250304', previousMonth, 0],
  ['a field holding a day in a future month', '20280704', nextMonth, 0],
  ['the picker stepped back to a past month', '20260920', previousMonth, 3],
  ['the picker stepped on to a future month', '20260920', nextMonth, 3],
  ['an empty field', '', nextMonth, 0],
  ['an incomplete field', '2026', nextMonth, 0],
] as const) {
  test(`fills today with Today from ${from}, closing and returning focus to Choose date without submitting`, async ({ page }) => {
    await openReport(page, held);
    await openPicker(page);
    for (let press = 0; press < presses; press += 1) await step(page).click();

    await todayButton(page).click();

    await expectTodayChosen(page);
  });
}

test('keeps Today available when today is already chosen, and closes with the field unchanged', async ({ page }) => {
  await openReport(page, TODAY_DIGITS);
  await openPicker(page);
  await expect(todayButton(page)).toBeEnabled();

  await todayButton(page).click();

  await expectTodayChosen(page);
});

for (const { name, open } of DAY_FIELDS) {
  test(`fills today into ${name} with Today, without submitting its form`, async ({ page }) => {
    await fixToday(page, TODAY);
    const field = await open(page);
    await field.fill('20250304');
    const address = page.url();

    await chooseDateOf(field).click();
    await todayButton(page).click();

    await expectPickerClosed(page);
    await expect(field).toHaveValue(TODAY_DIGITS);
    await expect(chooseDateOf(field)).toBeFocused();
    await expect(page).toHaveURL(address);
  });
}

for (const language of LANGUAGES) {
  test(`names the button for today ${TODAY_LABELS[language]} in ${language}`, async ({ page }) => {
    if (language !== 'en') await chooseLanguageAtSettings(page, language);
    await openReport(page, '20250304');
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await reportDatePickerButton(page).click();

    await todayButton(page, TODAY_LABELS[language]).click();

    await expect(reportDate(page)).toHaveValue(TODAY_DIGITS);
  });
}

for (const [held, focused] of [['20260920', 20], ['', 15]] as const) {
  test(`opens focused on day ${String(focused)} and reaches Today with Tab after the day grid`, async ({ page }) => {
    await openReport(page, held);
    await openPicker(page);
    await expectPickerOn(page, '2026/09', focused);

    await page.keyboard.press('Tab');

    await expect(todayButton(page)).toBeFocused();
  });
}

for (const key of ['Enter', 'Space']) {
  test(`presses Today with ${key}`, async ({ page }) => {
    await openReport(page, '20260920');
    await openPicker(page);
    await expectPickerOn(page, '2026/09', 20);
    await page.keyboard.press('Tab');
    await expect(todayButton(page)).toBeFocused();

    await page.keyboard.press(key);

    await expectTodayChosen(page);
  });
}

test('leaves the shown month and focus alone when a movement key is pressed on Today', async ({ page }) => {
  await openReport(page, '20260920');
  await openPicker(page);
  await expectPickerOn(page, '2026/09', 20);
  await page.keyboard.press('Tab');

  for (const key of MOVEMENT_KEYS) {
    await page.keyboard.press(key);
    await expect(todayButton(page), `focus after ${key}`).toBeFocused();
    await expect(monthHeading(page, '2026/09'), `the month after ${key}`).toBeVisible();
  }

  await page.keyboard.press('Shift+Tab');
  await expect(dayCell(page, 20)).toBeFocused();
});

test('has no Today while the month grid shows, and has it again with the day grid', async ({ page }) => {
  await openReport(page, '20260920');
  await openPicker(page);
  await expect(todayButton(page)).toBeVisible();

  await monthHeading(page, '2026/09').click();

  await expect(gridMonth(page, 'Mar 2026')).toBeVisible();
  await expect(todayButton(page)).toHaveCount(0);

  await gridMonth(page, 'Mar 2026').click();

  await expect(monthHeading(page, '2026/03')).toBeVisible();
  await expect(todayButton(page)).toBeVisible();
});

test('stands Today under the days of a six-week month, as wide as the day grid', async ({ page }) => {
  await openReport(page, '20260815');
  await openPicker(page);

  await expectTodayUnderTheDays(page, 31);
  await expectTodayAsWideAsTheGrid(page);
});

test('keeps Today in place from month to month in a popover', async ({ page }) => {
  await fixToday(page, TODAY);
  await page.goto(SETTINGS_PATH);
  const field = activeUntil(await openAdd(page, 'Assets', 'account'));
  await field.fill('20260115');
  await chooseDateOf(field).click();
  await expect(todayButton(page)).toBeVisible();

  await expectTodayStaysThroughMonths(page, '2026/01', MONTHS_UP_TO_SIX_WEEKS);
});

test("shows the whole popover, Today pressable, where it fits neither under nor above a Recurring entry's first day", async ({ page }) => {
  await fixToday(page, TODAY);
  await openEntryForm(page, 'Two-line mode');
  const field = firstDayField(await openAddOn(page, RECURRING_TAB));
  await field.fill('20250304');

  await chooseDateOf(field).click();
  await expect(todayButton(page)).toBeVisible();
  await waitFrames(page, 10);

  const frame = await frameOf(field);
  const { height } = await frameOf(dayPicker(page));
  expect(height, 'the picker does not fit above the field').toBeGreaterThan(frame.y);
  expect(height, 'the picker does not fit under the field').toBeGreaterThan(viewportOf(page).height - bottom(frame));
  await expectWhollyInViewport(page);
  await expect(todayButton(page)).toBeInViewport({ ratio: 1 });

  await todayButton(page).click();

  await expectPickerClosed(page);
  await expect(field).toHaveValue(TODAY_DIGITS);
  await expect(chooseDateOf(field)).toBeFocused();
});

test.describe('with Today in the sheet on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(PHONE);
  });

  test('keeps Today in place from month to month', async ({ page }) => {
    await openReport(page, '20260115');
    await openPicker(page);
    await expect(pickerSheet(page)).toBeVisible();

    await expectTodayStaysThroughMonths(page, '2026/01', MONTHS_UP_TO_SIX_WEEKS);
  });

  test('shows Today across the sheet, within the screen, and fills today when it is tapped', { tag: '@webkit' }, async ({ page }) => {
    await openReport(page, '20250304');
    await chooseDate(reportDateForm(page)).tap();
    const today = todayButton(page);
    await expect(pickerSheet(page)).toBeVisible();
    await expect(today).toBeInViewport({ ratio: 1 });
    await expectWithinPhone(page, today);
    await expectTodayUnderTheDays(page, 31);
    await expectTodayAsWideAsTheGrid(page);

    await today.tap();

    await expect(pickerSheet(page)).toBeHidden();
    await expect(reportDate(page)).toHaveValue(TODAY_DIGITS);
    await expect(chooseDate(reportDateForm(page))).toBeFocused();
    await expect(page).toHaveURL(REPORT_WITHOUT_QUERY);
  });
});

for (const [where, timezoneId, instant] of [
  ['ahead of', AHEAD_OF_THE_SERVER, '2026-09-14T12:00:00Z'],
  ['behind', BEHIND_THE_SERVER, '2026-09-16T05:00:00Z'],
] as const) {
  test.describe(`where the User's day is ${where} the UTC day`, () => {
    test.use({ timezoneId });

    test("fills the User's local day with Today", async ({ page }) => {
      await page.clock.setFixedTime(new Date(instant));
      await page.goto(ASSETS_AND_LIABILITIES_PATH);
      await expect(reportDateForm(page)).toBeVisible();
      await reportDate(page).fill('20250304');
      await openPicker(page);

      await todayButton(page).click();

      await expect(reportDate(page)).toHaveValue(TODAY_DIGITS);
    });
  });
}

test.describe('over midnight', () => {
  test.use({ timezoneId: 'UTC' });

  test('fills the new day with Today when midnight passes while the picker is open', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-09-14T23:59:00Z'));
    await page.goto(ASSETS_AND_LIABILITIES_PATH);
    await expect(reportDateForm(page)).toBeVisible();
    await reportDate(page).fill('20250304');
    await openPicker(page);
    await expect(todayButton(page)).toBeVisible();

    await page.clock.setFixedTime(new Date('2026-09-15T00:01:00Z'));
    await todayButton(page).click();

    await expect(reportDate(page)).toHaveValue(TODAY_DIGITS);
  });
});

test('holds Today, as it holds the day cells, while an Entry is being saved', async ({ page }) => {
  await fixToday(page, TODAY);
  const form = await openEntryForm(page, 'Two-line mode');
  const date = form.getByLabel('Date', { exact: true });
  await fillTwoLineEntry(form, twoLine({ day: '2026-09-20', memo: 'Held while saving' }));
  const saving = await holdServerActions(page, '/entries');

  try {
    await chooseDateOf(date).click();
    await expect(todayButton(page)).toBeVisible();
    await date.click();
    await page.keyboard.press('Enter');
    await expect(date).toBeDisabled();
    await expect(dayCell(page, 20)).toHaveAttribute('aria-disabled', 'true');
    await expect(todayButton(page)).toHaveAttribute('aria-disabled', 'true');

    await todayButton(page).click({ force: true });

    await expect(todayButton(page)).toBeVisible();
    await expect(date).toHaveValue('20260920');
  } finally {
    saving.release();
  }
});
