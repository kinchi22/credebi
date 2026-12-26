import { expect, test } from '@playwright/test';
import { choosePreset, fixToday, trigger } from './date-presets';
import {
  BUDGET_STEPS,
  expectBothDisabled,
  expectBothEnabled,
  fillRange,
  nextPeriod,
  openRange,
  previousPeriod,
  step,
  type Range,
} from './period-step';
import { queryOf } from './routes';
import { BOOKS_OPEN, signIn } from './session';

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
});

const MOVES: readonly (readonly [shown: Range, previous: Range, next: Range])[] = [
  [['2026-10', '2026-12'], ['2026-07', '2026-09'], ['2027-01', '2027-03']],
  [['2026-12', '2027-01'], ['2026-10', '2026-11'], ['2027-02', '2027-03']],
  [['2026-01', '2026-12'], ['2025-01', '2025-12'], ['2027-01', '2027-12']],
  [['2026-03', '2026-09'], ['2025-08', '2026-02'], ['2026-10', '2027-04']],
];

for (const [shown, previous, next] of MOVES) {
  test(`moves the Budget page from ${shown.join(' to ')} by the months it holds, both ways`, async ({ page }) => {
    await openRange(page, BUDGET_STEPS, shown);
    await step(page, previousPeriod(page), BUDGET_STEPS, previous);

    await openRange(page, BUDGET_STEPS, shown);
    await step(page, nextPeriod(page), BUDGET_STEPS, next);
  });
}

test('steps the Budget page by the length of a period typed and not yet submitted', async ({ page }) => {
  await openRange(page, BUDGET_STEPS, ['2025-01', '2025-01']);

  await fillRange(page, BUDGET_STEPS, ['2026-01', '2026-03']);

  await step(page, nextPeriod(page), BUDGET_STEPS, ['2026-04', '2026-06']);
});

test('names the period stepped to on the Date presets button of the Budget page', async ({ page }) => {
  await fixToday(page, '2026-09-15');
  await openRange(page, BUDGET_STEPS, ['2026-02', '2026-02']);
  await choosePreset(page, 'Quarter', 'Q4 2026');
  await BUDGET_STEPS.expectRange(page, ['2026-10', '2026-12']);

  await step(page, nextPeriod(page), BUDGET_STEPS, ['2027-01', '2027-03']);

  await expect(trigger(page)).toHaveAccessibleName('Q1 2027');
  expect(queryOf(page).has('preset')).toBe(false);
});

test('disables both period buttons on the Budget page while From month is later than To month', async ({ page }) => {
  await openRange(page, BUDGET_STEPS, ['2026-05', '2026-06']);
  await expectBothEnabled(page);

  await fillRange(page, BUDGET_STEPS, ['2026-07', '2026-06']);
  await expectBothDisabled(page);

  await fillRange(page, BUDGET_STEPS, ['2026-05', '2026-06']);
  await expectBothEnabled(page);
});

test('disables the period button that would leave the calendar, for a period of several months', async ({ page }) => {
  await openRange(page, BUDGET_STEPS, ['0001-01', '0001-03']);
  await expect(nextPeriod(page)).toBeEnabled();
  await expect(previousPeriod(page)).toBeDisabled();

  await openRange(page, BUDGET_STEPS, ['9999-10', '9999-12']);
  await expect(previousPeriod(page)).toBeEnabled();
  await expect(nextPeriod(page)).toBeDisabled();
});
