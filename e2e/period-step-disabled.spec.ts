import { expect, test } from '@playwright/test';
import {
  BUDGET_STEPS,
  expectBothDisabled,
  expectBothEnabled,
  fillRange,
  nextPeriod,
  openRange,
  previousPeriod,
  RANGE_STEP_SCREENS,
  STEP_SCREENS,
  type Range,
  type StepScreen,
} from './period-step';
import { BOOKS_OPEN, signIn } from './session';

const shownRange = (screen: StepScreen): Range => {
  if (screen === BUDGET_STEPS) return ['2026-05', '2026-05'];
  return screen.unit === 'month' ? ['2026-05', '2026-06'] : ['2026-05-01', '2026-05-31'];
};

type End = 'previous' | 'next';

const ENDS_BY_DAY: readonly (readonly [Range, End])[] = [
  [['0001-01-01', '0001-01-31'], 'previous'],
  [['0001-01-05', '0001-01-14'], 'previous'],
  [['9999-12-01', '9999-12-31'], 'next'],
  [['9999-12-20', '9999-12-29'], 'next'],
];

const endsOf = (screen: StepScreen): readonly (readonly [Range, End])[] => {
  if (screen === BUDGET_STEPS) {
    return [
      [['0001-01', '0001-01'], 'previous'],
      [['9999-12', '9999-12'], 'next'],
    ];
  }
  if (screen.unit === 'month') {
    return [
      [['0001-01', '0001-03'], 'previous'],
      [['9999-10', '9999-12'], 'next'],
    ];
  }
  return ENDS_BY_DAY;
};

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
});

for (const screen of STEP_SCREENS) {
  test(`disables both period buttons on ${screen.name} while a field is empty`, async ({ page }) => {
    await openRange(page, screen, shownRange(screen));
    await expectBothEnabled(page);

    for (const [index, field] of screen.fields.entries()) {
      await field(page).fill('');
      await expectBothDisabled(page);
      await fillRange(page, screen, shownRange(screen));
      await expect(field(page), `field ${String(index)} is filled again`).not.toHaveValue('');
      await expectBothEnabled(page);
    }
  });

  for (const [range, end] of endsOf(screen)) {
    test(`disables the ${end} period button alone on ${screen.name} at ${range.join(' to ')}`, async ({ page }) => {
      await openRange(page, screen, range);

      const [off, on] = end === 'previous' ? [previousPeriod(page), nextPeriod(page)] : [nextPeriod(page), previousPeriod(page)];
      await expect(on).toBeEnabled();
      await expect(off).toBeDisabled();
    });
  }
}

for (const screen of RANGE_STEP_SCREENS) {
  test(`disables both period buttons on ${screen.name} while From is later than To`, async ({ page }) => {
    await openRange(page, screen, shownRange(screen));
    await expectBothEnabled(page);
    const later: Range = screen.unit === 'month' ? ['2026-07', '2026-06'] : ['2026-06-01', '2026-05-31'];

    await fillRange(page, screen, later);
    await expectBothDisabled(page);

    await fillRange(page, screen, shownRange(screen));
    await expectBothEnabled(page);
  });
}
