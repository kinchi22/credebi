import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { choosePreset, fixToday, inUnit, NO_PRESET, trigger } from './date-presets';
import { entryOn, entrySearchForm, postEntries, titleField } from './entries';
import { accountField, chooseAccount, resultFor } from './entry-search';
import {
  BUDGET_STEPS,
  DAY_STEP_SCREENS,
  ENTRY_SEARCH_STEPS,
  expectShown,
  fillRange,
  INCOME_STATEMENT_STEPS,
  INCOME_TREND_STEPS,
  nextPeriod,
  openRange,
  previousPeriod,
  RANGE_STEP_SCREENS,
  step,
  STEP_SCREENS,
  TREND_STEPS,
  type Range,
  type StepScreen,
} from './period-step';
import { queryOf } from './routes';
import { LATE_FRAMES, watchNavigationUrls } from './search-pending';
import { BOOKS_OPEN, signIn } from './session';
import { waitFrames } from './viewport';

const TODAY = '2026-09-15';

const DAY_RANGES: readonly (readonly [shown: Range, previous: Range, next: Range])[] = [
  [['2026-12-01', '2026-12-31'], ['2026-11-01', '2026-11-30'], ['2027-01-01', '2027-01-31']],
  [['2026-10-01', '2026-12-31'], ['2026-07-01', '2026-09-30'], ['2027-01-01', '2027-03-31']],
  [['2026-01-01', '2026-12-31'], ['2025-01-01', '2025-12-31'], ['2027-01-01', '2027-12-31']],
  [['2028-02-01', '2028-02-29'], ['2028-01-01', '2028-01-31'], ['2028-03-01', '2028-03-31']],
  [['2026-11-26', '2026-12-25'], ['2026-10-26', '2026-11-25'], ['2026-12-26', '2027-01-25']],
  [['2026-12-01', '2026-12-15'], ['2026-11-16', '2026-11-30'], ['2026-12-16', '2026-12-30']],
  [['2028-02-01', '2028-02-28'], ['2028-01-04', '2028-01-31'], ['2028-02-29', '2028-03-27']],
  [['2026-11-30', '2026-12-29'], ['2026-10-31', '2026-11-29'], ['2026-12-30', '2027-01-28']],
  [['2026-12-25', '2026-12-25'], ['2026-12-24', '2026-12-24'], ['2026-12-26', '2026-12-26']],
];

const MONTH_RANGES: readonly (readonly [screen: StepScreen, shown: Range, previous: Range, next: Range])[] = [
  [TREND_STEPS, ['2026-10', '2026-12'], ['2026-07', '2026-09'], ['2027-01', '2027-03']],
  [TREND_STEPS, ['2026-12', '2027-01'], ['2026-10', '2026-11'], ['2027-02', '2027-03']],
  [INCOME_TREND_STEPS, ['2026-10', '2026-12'], ['2026-07', '2026-09'], ['2027-01', '2027-03']],
  [INCOME_TREND_STEPS, ['2026-12', '2027-01'], ['2026-10', '2026-11'], ['2027-02', '2027-03']],
  [BUDGET_STEPS, ['2026-12', '2026-12'], ['2026-11', '2026-11'], ['2027-01', '2027-01']],
  [BUDGET_STEPS, ['2027-01', '2027-01'], ['2026-12', '2026-12'], ['2027-02', '2027-02']],
];

const starting = (screen: StepScreen): readonly [shown: Range, next: Range, after: Range] => {
  if (screen === BUDGET_STEPS) return [['2026-03', '2026-03'], ['2026-04', '2026-04'], ['2026-05', '2026-05']];
  if (screen.unit === 'month') return [['2026-03', '2026-04'], ['2026-05', '2026-06'], ['2026-07', '2026-08']];
  return [['2026-03-01', '2026-03-31'], ['2026-04-01', '2026-04-30'], ['2026-05-01', '2026-05-31']];
};

test.beforeEach(async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
});

for (const screen of DAY_STEP_SCREENS) {
  for (const [shown, previous, next] of DAY_RANGES) {
    test(`moves ${shown.join(' to ')} on ${screen.name} to the period before it and the period after it`, async ({ page }) => {
      await openRange(page, screen, shown);
      await step(page, previousPeriod(page), screen, previous);

      await openRange(page, screen, shown);
      await step(page, nextPeriod(page), screen, next);
    });
  }
}

for (const [screen, shown, previous, next] of MONTH_RANGES) {
  test(`moves ${shown.join(' to ')} on ${screen.name} by the months it holds, both ways`, async ({ page }) => {
    await openRange(page, screen, shown);
    await step(page, previousPeriod(page), screen, previous);

    await openRange(page, screen, shown);
    await step(page, nextPeriod(page), screen, next);
  });
}

for (const screen of STEP_SCREENS) {
  const [shown, next, after] = starting(screen);

  test(`sends one request for a press on ${screen.name}, with both ends changed`, async ({ page }) => {
    await openRange(page, screen, shown);
    const sent = watchNavigationUrls(page, screen);

    await step(page, nextPeriod(page), screen, next);
    await waitFrames(page, LATE_FRAMES);

    const asked = sent().map((url) =>
      Object.fromEntries(Object.keys(screen.query(next)).map((name) => [name, url.searchParams.get(name)])),
    );
    expect(asked).toEqual([screen.query(next)]);
  });

  test(`starts a step on ${screen.name} from the range typed and not yet submitted`, async ({ page }) => {
    const [typed, typedNext] = starting(screen);
    await openRange(page, screen, screen.unit === 'month' ? ['2025-01', '2025-01'] : ['2025-01-01', '2025-01-31']);

    await fillRange(page, screen, typed);
    await step(page, nextPeriod(page), screen, typedNext);
  });

  test(`adds a history entry for each step on ${screen.name}`, async ({ page }) => {
    await openRange(page, screen, shown);
    await step(page, nextPeriod(page), screen, next);
    await step(page, nextPeriod(page), screen, after);

    await page.goBack();
    await expectShown(page, screen, next);
    await page.goBack();
    await expectShown(page, screen, shown);
    await page.goForward();
    await expectShown(page, screen, next);
  });
}

test('keeps the Account, Description and Memo of Entry search as the form shows them', async ({ page }) => {
  const title = `Step ${randomUUID().slice(0, 8)}`;
  const memo = `Kept ${randomUUID()}`;
  await postEntries(page, [
    { ...entryOn('2026-05-10', memo, 'Cash', 'Salary', '11111'), title },
    { ...entryOn('2026-06-10', memo, 'Cash', 'Salary', '22222'), title },
  ]);
  const may: Range = ['2026-05-01', '2026-05-31'];
  const june: Range = ['2026-06-01', '2026-06-30'];
  await openRange(page, ENTRY_SEARCH_STEPS, may);
  await chooseAccount(page, 'Cash');
  await titleField(entrySearchForm(page)).fill(title);
  await entrySearchForm(page).getByLabel('Memo', { exact: true }).fill(memo);

  await step(page, nextPeriod(page), ENTRY_SEARCH_STEPS, june);

  await expect(accountField(page)).toHaveValue('Cash');
  await expect(titleField(entrySearchForm(page))).toHaveValue(title);
  await expect(entrySearchForm(page).getByLabel('Memo', { exact: true })).toHaveValue(memo);
  await expect(resultFor(page, memo)).toHaveCount(1);
  await expect(resultFor(page, memo)).toContainText('22,222');
  expect(queryOf(page).get('account')).toBeTruthy();
  expect(queryOf(page).get('title')).toBe(title);
  expect(queryOf(page).get('memo')).toBe(memo);
});

for (const screen of RANGE_STEP_SCREENS) {
  test(`names the range stepped to on the Date presets button of ${screen.name}, and carries no preset`, async ({ page }) => {
    await fixToday(page, TODAY);
    await openRange(page, screen, inUnit(screen, '2026-02-01', '2026-02-28'));
    await choosePreset(page, 'Quarter', 'Q4 2026');
    await screen.expectRange(page, inUnit(screen, '2026-10-01', '2026-12-31'));

    await step(page, nextPeriod(page), screen, inUnit(screen, '2027-01-01', '2027-03-31'));

    await expect(trigger(page)).toHaveAccessibleName('Q1 2027');
    expect(queryOf(page).has('preset')).toBe(false);
  });
}

test('reads Choose a period once a step leaves a Relative preset on the Income statement', async ({ page }) => {
  await fixToday(page, TODAY);
  await openRange(page, INCOME_STATEMENT_STEPS, ['2026-02-01', '2026-02-28']);
  await choosePreset(page, 'Relative', 'Last 6 months');
  await expect(trigger(page)).toHaveAccessibleName('Last 6 months');
  await INCOME_STATEMENT_STEPS.expectRange(page, ['2026-03-16', '2026-09-15']);

  await step(page, nextPeriod(page), INCOME_STATEMENT_STEPS, ['2026-09-16', '2027-03-15']);

  await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
  expect(queryOf(page).has('preset')).toBe(false);
});
