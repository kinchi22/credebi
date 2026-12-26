import { expect, test } from '@playwright/test';
import {
  DAY_STEP_SCREENS,
  ENTRY_SEARCH_STEPS,
  expectShown,
  fillRange,
  nextPeriod,
  openRange,
  previousPeriod,
  step,
  STEP_SCREENS,
  TREND_STEPS,
  type Range,
  type StepScreen,
} from './period-step';
import { queryOf } from './routes';
import { FIGURE_B, FIGURE_B_CUMULATIVE, resultText, signInWithSeededEntries, type Seeded } from './progressive-pages';
import { LATE_FRAMES, stallNavigations } from './search-pending';
import { injectFaults } from './section-faults';
import { busySections } from './section-states';
import { BOOKS_OPEN, signIn } from './session';
import { waitFrames } from './viewport';

const monthRange = (screen: StepScreen, month: string, last: string): Range =>
  screen.unit === 'month' ? [month, month] : [`${month}-01`, `${month}-${last}`];

const lastShown = (screen: StepScreen, seeded: Seeded): string => {
  if (screen === ENTRY_SEARCH_STEPS) return seeded.memoB;
  return screen === TREND_STEPS ? FIGURE_B_CUMULATIVE : FIGURE_B;
};

for (const screen of STEP_SCREENS) {
  test(`moves three periods on ${screen.name} for three presses made while the result is loading`, async ({ page }) => {
    const seeded = await signInWithSeededEntries(page);
    await openRange(page, screen, monthRange(screen, '2026-03', '31'));
    const held = await stallNavigations(page, screen);

    for (const presses of [1, 2, 3]) {
      await nextPeriod(page).click();
      await expect.poll(held.sent).toBe(presses);
    }
    await held.release();

    const june = monthRange(screen, '2026-06', '30');
    await expectShown(page, screen, june);
    await expect(resultText(page)).toContainText(lastShown(screen, seeded));
    await expect(nextPeriod(page)).toBeFocused();
    await waitFrames(page, LATE_FRAMES);
    await expectShown(page, screen, june);
    expect(held.sent()).toBe(3);
  });
}

for (const screen of DAY_STEP_SCREENS) {
  test(`goes on by days on ${screen.name} for a press made while a step by days is loading`, async ({ page }) => {
    await signInWithSeededEntries(page);
    await openRange(page, screen, ['2026-10-02', '2026-10-31']);
    const held = await stallNavigations(page, screen);

    for (const presses of [1, 2]) {
      await nextPeriod(page).click();
      await expect.poll(held.sent).toBe(presses);
    }
    await held.release();

    await expectShown(page, screen, ['2026-12-01', '2026-12-30']);
  });
}

for (const screen of DAY_STEP_SCREENS) {
  test(`returns to the first range on ${screen.name} for a press back made while a step by days is loading`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const first: Range = ['2026-10-02', '2026-10-31'];
    await openRange(page, screen, first);
    const held = await stallNavigations(page, screen);

    await nextPeriod(page).click();
    await expect.poll(held.sent).toBe(1);
    await previousPeriod(page).click();
    await expect.poll(held.sent).toBe(2);
    await held.release();

    await expect.poll(() => queryOf(page).get('step')).toBe('days');
    await expectShown(page, screen, first);
    await waitFrames(page, LATE_FRAMES);
    await expectShown(page, screen, first);
  });

  test(`steps from a range typed on ${screen.name} while a step by days is loading`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openRange(page, screen, ['2026-10-02', '2026-10-31']);
    const held = await stallNavigations(page, screen);

    await nextPeriod(page).click();
    await expect.poll(held.sent).toBe(1);
    await fillRange(page, screen, ['2026-06-01', '2026-06-30']);
    await nextPeriod(page).click();
    await expect.poll(held.sent).toBe(2);
    await held.release();

    const july: Range = ['2026-07-01', '2026-07-31'];
    await expectShown(page, screen, july);
    await waitFrames(page, LATE_FRAMES);
    await expectShown(page, screen, july);
    expect(queryOf(page).get('step')).toBeNull();
  });
}

test('steps again on Entry search while the form is back and the results are still loading', async ({ page }) => {
  const seeded = await signInWithSeededEntries(page);
  const screen = ENTRY_SEARCH_STEPS;
  await openRange(page, screen, ['2026-03-01', '2026-03-31']);
  const faults = await injectFaults(page, { 'entry-search.results': 'hold' });

  await step(page, nextPeriod(page), screen, ['2026-04-01', '2026-04-30']);
  await expect(busySections(page)).toHaveCount(1);
  await step(page, nextPeriod(page), screen, ['2026-05-01', '2026-05-31']);
  await expect(busySections(page)).toHaveCount(1);
  await expect(nextPeriod(page)).toBeFocused();
  await faults.set({});
  await faults.release('entry-search.results');

  await expect(resultText(page)).toContainText(seeded.memoA);
});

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
