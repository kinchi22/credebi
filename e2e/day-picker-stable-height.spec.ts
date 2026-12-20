import { expect, test } from '@playwright/test';
import { activeUntil, BOOKS_OPEN, openAdd } from './accounts';
import { reportDate, reportDateForm } from './assets-and-liabilities';
import { fixToday } from './date-presets';
import { chooseDate, chooseDateOf, frameOf } from './day-input';
import { dayPicker, expectMonthButtonsStayThroughMonths, pickerSheet, previousMonth } from './day-picker';
import { SETTINGS_PATH, ASSETS_AND_LIABILITIES_PATH } from './routes';
import { signIn } from './session';
import { PHONE, waitFrames, WIDE } from './viewport';

const TODAY = '2026-09-15';

const FIRST_MONTH = '2026/01';

const MONTHS_OF_4_TO_6_WEEKS = ['2026/02', '2026/03', '2026/04', '2026/05'] as const;

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await fixToday(page, TODAY);
});

test('keeps its month buttons where they are from month to month in a popover opened above its field', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto(SETTINGS_PATH);
  const field = activeUntil(await openAdd(page, 'Assets', 'account'));
  await field.fill('20260115');
  await chooseDateOf(field).click();
  await expect(previousMonth(page)).toBeVisible();
  await waitFrames(page, 10);
  const picker = await frameOf(dayPicker(page));
  const frame = await frameOf(field);
  expect(picker.y + picker.height, 'the popover opened above its field').toBeLessThanOrEqual(frame.y);

  await expectMonthButtonsStayThroughMonths(page, FIRST_MONTH, MONTHS_OF_4_TO_6_WEEKS);
});

test('keeps its month buttons where they are from month to month in the sheet on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(ASSETS_AND_LIABILITIES_PATH);
  await expect(reportDateForm(page)).toBeVisible();
  await reportDate(page).fill('20260115');
  await chooseDate(reportDateForm(page)).click();
  await expect(pickerSheet(page)).toBeVisible();

  await expectMonthButtonsStayThroughMonths(page, FIRST_MONTH, MONTHS_OF_4_TO_6_WEEKS);
});
