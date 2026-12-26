import { expect, test, type Page } from '@playwright/test';
import {
  budgetPath,
  budgetTable,
  expectBudgetPeriod,
  expectFigure,
  planBudget,
  showBudgetPeriod,
  signInForBudget,
} from './budget';
import {
  CATEGORIES,
  choosePreset,
  DIRECTIONS,
  fixToday,
  NO_PRESET,
  openPicker,
  presetChoice,
  relativeName,
  relativeRange,
  trigger,
  type Category,
  type Screen,
} from './date-presets';
import { BUDGET_PATH, queryOf } from './routes';
import { selectTab } from './tabs';
import { WIDE } from './viewport';

const TODAY = '2026-09-15';

const BUDGET_SCREEN: Screen = {
  name: 'the Budget page',
  path: BUDGET_PATH,
  unit: 'month',
  custom: ['2026-02', '2026-05'],
  lengths: [3, 6, 12, 24, 36],
  rangePath: budgetPath,
  show: showBudgetPeriod,
  expectRange: expectBudgetPeriod,
};

async function expectAsked(page: Page, from: string, to: string): Promise<void> {
  await expectBudgetPeriod(page, from, to);
  await expect(page).toHaveURL((url) => url.searchParams.get('from') === from && url.searchParams.get('to') === to);
}

test("offers the trend's Date presets: Year, Quarter, Month, and Relative of 3, 6, 12, 24 and 36 months", async ({ page }) => {
  await signInForBudget(page);
  await page.setViewportSize(WIDE);
  await fixToday(page, TODAY);
  await page.goto(budgetPath('2026-09'));

  const dialog = await openPicker(page);
  await expect(dialog.getByRole('tab')).toHaveText([...CATEGORIES]);
  await selectTab(dialog, 'Relative');

  for (const direction of DIRECTIONS) {
    for (const months of BUDGET_SCREEN.lengths) {
      await expect(presetChoice(dialog, relativeName(direction, months))).toBeVisible();
    }
    await expect(presetChoice(dialog, relativeName(direction, 1))).toHaveCount(0);
  }
});

test('shows the period of a Year, Quarter or Month preset at once, summed over its months, and names the preset on the button', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await planBudget(page, '2025-03', { Food: '10' });
  await planBudget(page, '2026-04', { Food: '200' });
  await planBudget(page, '2026-06', { Food: '3000' });
  await page.setViewportSize(WIDE);
  await fixToday(page, TODAY);
  await page.goto(BUDGET_PATH);
  await expectBudgetPeriod(page, '2026-09');

  const chosen: readonly (readonly [Category, string, string, string, string])[] = [
    ['Year', '2026', '2026-01', '2026-12', '3,200'],
    ['Quarter', 'Q2 2026', '2026-04', '2026-06', '3,200'],
    ['Month', 'Apr 2026', '2026-04', '2026-04', '200'],
    ['Year', '2025', '2025-01', '2025-12', '10'],
  ];
  for (const [within, name, from, to, budget] of chosen) {
    await choosePreset(page, within, name);
    await expectAsked(page, from, to);
    await expect(trigger(page)).toHaveAccessibleName(name);
    await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', budget);
  }
});

test('shows the period of every Relative preset at once, each counting the current month', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await page.setViewportSize(WIDE);
  await fixToday(page, TODAY);
  await page.goto(budgetPath('2026-02'));
  await expectBudgetPeriod(page, '2026-02');

  for (const direction of DIRECTIONS) {
    for (const months of BUDGET_SCREEN.lengths) {
      const name = relativeName(direction, months);
      await choosePreset(page, 'Relative', name);
      await expectAsked(page, ...relativeRange(BUDGET_SCREEN, TODAY, direction, months));
      await expect(trigger(page)).toHaveAccessibleName(name);
    }
  }
});

test('names on the button the preset a period in the address matches, and none for any other', async ({ page }) => {
  await signInForBudget(page);
  await fixToday(page, TODAY);

  for (const [from, to, name] of [
    ['2026-04', '2026-06', 'Q2 2026'],
    ['2025-01', '2025-12', '2025'],
    ['2026-08', '2026-08', 'Aug 2026'],
    ['2026-02', '2026-05', NO_PRESET],
  ] as const) {
    await page.goto(budgetPath(from, to));
    await expectBudgetPeriod(page, from, to);
    await expect(trigger(page)).toHaveAccessibleName(name);
    expect(queryOf(page).has('preset')).toBe(false);
  }
});
