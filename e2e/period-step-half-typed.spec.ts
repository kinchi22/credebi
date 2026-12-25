import { test } from '@playwright/test';
import { shownDay } from './day-input';
import {
  BUDGET_STEPS,
  expectBothDisabled,
  expectBothEnabled,
  openRange,
  STEP_SCREENS,
  type Range,
  type StepScreen,
} from './period-step';
import { BOOKS_OPEN, signIn } from './session';

const UNFINISHED = {
  day: [
    ['incomplete', '2026050'],
    ['not a real day', '20260230'],
  ],
  month: [
    ['incomplete', '20260'],
    ['not a real month', '202613'],
  ],
} as const;

const shownRange = (screen: StepScreen): Range => {
  if (screen === BUDGET_STEPS) return ['2026-05', '2026-05'];
  return screen.unit === 'month' ? ['2026-05', '2026-06'] : ['2026-05-01', '2026-05-31'];
};

for (const screen of STEP_SCREENS) {
  for (const [what, typed] of UNFINISHED[screen.unit]) {
    test(`disables both period buttons on ${screen.name} while a field is ${what}`, async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const range = shownRange(screen);
      await openRange(page, screen, range);
      await expectBothEnabled(page);

      for (const [index, field] of screen.fields.entries()) {
        await field(page).fill(typed);
        await expectBothDisabled(page);

        await field(page).fill(shownDay(range[index] ?? ''));
        await expectBothEnabled(page);
      }
    });
  }
}
