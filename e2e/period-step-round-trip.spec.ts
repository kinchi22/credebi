import { expect, test, type Page } from '@playwright/test';
import { choosePreset, fixToday, trigger } from './date-presets';
import {
  BUDGET_STEPS,
  DAY_STEP_SCREENS,
  expectShown,
  fillRange,
  nextPeriod,
  openRange,
  previousPeriod,
  step,
  INCOME_TREND_STEPS,
  TREND_STEPS,
  type Range,
  type StepScreen,
} from './period-step';
import { queryOf } from './routes';
import { openHydrated, submitButton, waitUntilHydrated } from './search-pending';
import { BOOKS_OPEN, signIn } from './session';

const FIRST: Range = ['2026-10-02', '2026-10-31'];
const WHOLE_MONTH: Range = ['2026-11-01', '2026-11-30'];
const SECOND_BY_DAYS: Range = ['2026-12-01', '2026-12-30'];
const MONTH_BEFORE: Range = ['2026-10-01', '2026-10-31'];

const stepOf = (page: Page): string | null => queryOf(page).get('step');

async function stepByDaysToAWholeMonth(page: Page, screen: StepScreen): Promise<void> {
  await openRange(page, screen, FIRST);
  await step(page, nextPeriod(page), screen, WHOLE_MONTH);
  await expect.poll(() => stepOf(page)).toBe('days');
}

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
});

for (const screen of DAY_STEP_SCREENS) {
  test.describe(`${screen.name}: stepping by days`, () => {
    test('goes on by days from a range that looks like a whole month, both ways', async ({ page }) => {
      await stepByDaysToAWholeMonth(page, screen);

      await step(page, previousPeriod(page), screen, FIRST);
      await step(page, nextPeriod(page), screen, WHOLE_MONTH);
      await step(page, nextPeriod(page), screen, SECOND_BY_DAYS);
      await step(page, previousPeriod(page), screen, WHOLE_MONTH);
      await step(page, previousPeriod(page), screen, FIRST);
    });

    test('names the whole month landed on as a Date preset, and still goes on by days', async ({ page }) => {
      await fixToday(page, '2026-09-15');
      await stepByDaysToAWholeMonth(page, screen);

      await expect(trigger(page)).toHaveAccessibleName('Nov 2026');
      await step(page, nextPeriod(page), screen, SECOND_BY_DAYS);
    });

    test('still goes by days after a reload', async ({ page }) => {
      await stepByDaysToAWholeMonth(page, screen);

      await page.reload();
      await waitUntilHydrated(page);
      await expectShown(page, screen, WHOLE_MONTH);
      await step(page, previousPeriod(page), screen, FIRST);
    });

    test('still goes by days after going back and forward', async ({ page }) => {
      await stepByDaysToAWholeMonth(page, screen);
      await step(page, nextPeriod(page), screen, SECOND_BY_DAYS);

      await page.goBack();
      await expectShown(page, screen, WHOLE_MONTH);
      await step(page, previousPeriod(page), screen, FIRST);

      await page.goBack();
      await expectShown(page, screen, WHOLE_MONTH);
      await page.goBack();
      await expectShown(page, screen, FIRST);
      await page.goForward();
      await expectShown(page, screen, WHOLE_MONTH);
      await step(page, nextPeriod(page), screen, SECOND_BY_DAYS);
    });

    test('ends when the range shown is submitted again', async ({ page }) => {
      await stepByDaysToAWholeMonth(page, screen);

      await submitButton(page).click();
      await expect.poll(() => stepOf(page)).toBeNull();
      await screen.expectRange(page, WHOLE_MONTH);

      await step(page, previousPeriod(page), screen, MONTH_BEFORE);
    });

    test('ends when a Date preset is chosen', async ({ page }) => {
      await fixToday(page, '2026-09-15');
      await stepByDaysToAWholeMonth(page, screen);

      await choosePreset(page, 'Month', 'Nov 2026');
      await expect.poll(() => stepOf(page)).toBeNull();
      await screen.expectRange(page, WHOLE_MONTH);

      await step(page, previousPeriod(page), screen, MONTH_BEFORE);
    });

    test('is not carried on to a range typed and not yet submitted', async ({ page }) => {
      await stepByDaysToAWholeMonth(page, screen);

      await fillRange(page, screen, ['2026-06-01', '2026-06-30']);
      await step(page, nextPeriod(page), screen, ['2026-07-01', '2026-07-31']);

      expect(stepOf(page)).toBeNull();
    });

    test('leaves the range shown as the URL gives it, and any other value of step is ignored', async ({ page }) => {
      await openHydrated(page, `${screen.path(WHOLE_MONTH)}&step=days`);
      await screen.expectRange(page, WHOLE_MONTH);
      await step(page, previousPeriod(page), screen, FIRST);

      await openHydrated(page, `${screen.path(WHOLE_MONTH)}&step=months`);
      await screen.expectRange(page, WHOLE_MONTH);
      await step(page, previousPeriod(page), screen, MONTH_BEFORE);
      expect(stepOf(page)).toBeNull();
    });

    test('writes no step when a range moves by months', async ({ page }) => {
      await openRange(page, screen, MONTH_BEFORE);

      await step(page, nextPeriod(page), screen, WHOLE_MONTH);

      expect(stepOf(page)).toBeNull();
    });
  });
}

const MONTH_SCREENS: readonly (readonly [StepScreen, Range, Range])[] = [
  [TREND_STEPS, ['2026-10', '2026-11'], ['2026-12', '2027-01']],
  [INCOME_TREND_STEPS, ['2026-10', '2026-11'], ['2026-12', '2027-01']],
  [BUDGET_STEPS, ['2026-10', '2026-10'], ['2026-11', '2026-11']],
];

for (const [screen, shown, next] of MONTH_SCREENS) {
  test(`writes no step on ${screen.name}`, async ({ page }) => {
    await openRange(page, screen, shown);

    await step(page, nextPeriod(page), screen, next);

    expect(stepOf(page)).toBeNull();
  });
}
