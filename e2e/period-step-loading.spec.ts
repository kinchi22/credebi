import { expect, test } from '@playwright/test';
import {
  ENTRY_SEARCH_STEPS,
  expectShown,
  nextPeriod,
  openRange,
  step,
  STEP_SCREENS,
  TREND_STEPS,
  type Range,
  type StepScreen,
} from './period-step';
import { FIGURE_B, FIGURE_B_CUMULATIVE, resultText, signInWithSeededEntries, type Seeded } from './progressive-pages';
import { LATE_FRAMES, stallNavigations } from './search-pending';
import { injectFaults } from './section-faults';
import { busySections } from './section-states';
import { waitFrames } from './viewport';

const inUnit = (screen: StepScreen, month: string, last: string): Range =>
  screen.unit === 'month' ? [month, month] : [`${month}-01`, `${month}-${last}`];

const lastShown = (screen: StepScreen, seeded: Seeded): string => {
  if (screen === ENTRY_SEARCH_STEPS) return seeded.memoB;
  return screen === TREND_STEPS ? FIGURE_B_CUMULATIVE : FIGURE_B;
};

for (const screen of STEP_SCREENS) {
  test(`moves three periods on ${screen.name} for three presses made while the result is loading`, async ({ page }) => {
    const seeded = await signInWithSeededEntries(page);
    await openRange(page, screen, inUnit(screen, '2026-03', '31'));
    const held = await stallNavigations(page, screen.navigations);

    for (const presses of [1, 2, 3]) {
      await nextPeriod(page).click();
      await expect.poll(held.sent).toBe(presses);
    }
    await held.release();

    const june = inUnit(screen, '2026-06', '30');
    await expectShown(page, screen, june);
    await expect(resultText(page)).toContainText(lastShown(screen, seeded));
    await expect(nextPeriod(page)).toBeFocused();
    await waitFrames(page, LATE_FRAMES);
    await expectShown(page, screen, june);
    expect(held.sent()).toBe(3);
  });
}

test('steps again on Entry search once the form is back from its Skeleton, with the focus on the button pressed', async ({ page }) => {
  await signInWithSeededEntries(page);
  const screen = ENTRY_SEARCH_STEPS;
  await openRange(page, screen, ['2026-03-01', '2026-03-31']);
  const faults = await injectFaults(page, { 'entry-search.form': 'hold' });

  await nextPeriod(page).click();
  await expect(busySections(page)).not.toHaveCount(0);
  await expect(nextPeriod(page)).toHaveCount(0);
  await faults.set({});
  await faults.release('entry-search.form');

  await expectShown(page, screen, ['2026-04-01', '2026-04-30']);
  await expect(nextPeriod(page)).toBeFocused();
  await step(page, nextPeriod(page), screen, ['2026-05-01', '2026-05-31']);
});
