import { expect, type Locator, type Page } from '@playwright/test';
import { expectRange as expectTrendRange, fromMonth, toMonth, trendRangePath } from './assets-and-liabilities-trend';
import { BUDGET_NAVIGATIONS, budgetPath, expectBudgetMonth, monthField } from './budget';
import { shownDay } from './day-input';
import { expectSearchRange, fromField, toField } from './entry-search';
import { type Language } from './language';
import { expectPeriod, periodFrom, periodTo } from './income-statement';
import { BUDGET_PATH, ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, rangePath, TREND_PATH, withQuery } from './routes';
import { PENDING_SCREENS, searchForm, waitUntilHydrated, type NavigatingScreen } from './search-pending';

export type Range = readonly [from: string, to: string];

export type StepScreen = {
  readonly name: string;
  readonly unit: 'day' | 'month';
  readonly pathWithoutQuery: string;
  readonly navigations: NavigatingScreen;
  readonly path: (range: Range) => string;
  readonly query: (range: Range) => Readonly<Record<string, string>>;
  readonly fields: readonly ((page: Page) => Locator)[];
  readonly expectRange: (page: Page, range: Range) => Promise<void>;
};

function navigatingTo(path: string): NavigatingScreen {
  const found = PENDING_SCREENS.find((screen) => screen.view.pathWithoutQuery === path);
  if (found === undefined) throw new Error(`${path} is not a screen with a search`);
  return found;
}

const fromAndTo = ([from, to]: Range): Readonly<Record<string, string>> => ({ from, to });

export const ENTRY_SEARCH_STEPS: StepScreen = {
  name: 'Entry search',
  unit: 'day',
  pathWithoutQuery: ENTRY_SEARCH_PATH,
  navigations: navigatingTo(ENTRY_SEARCH_PATH),
  path: ([from, to]) => rangePath(ENTRY_SEARCH_PATH, from, to),
  query: fromAndTo,
  fields: [fromField, toField],
  expectRange: (page, [from, to]) => expectSearchRange(page, from, to),
};

export const INCOME_STATEMENT_STEPS: StepScreen = {
  name: 'the Income statement',
  unit: 'day',
  pathWithoutQuery: INCOME_STATEMENT_PATH,
  navigations: navigatingTo(INCOME_STATEMENT_PATH),
  path: ([from, to]) => rangePath(INCOME_STATEMENT_PATH, from, to),
  query: fromAndTo,
  fields: [periodFrom, periodTo],
  expectRange: (page, [from, to]) => expectPeriod(page, from, to),
};

export const TREND_STEPS: StepScreen = {
  name: 'the Assets and liabilities trend',
  unit: 'month',
  pathWithoutQuery: TREND_PATH,
  navigations: navigatingTo(TREND_PATH),
  path: ([from, to]) => trendRangePath(from, to),
  query: fromAndTo,
  fields: [fromMonth, toMonth],
  expectRange: (page, [from, to]) => expectTrendRange(page, from, to),
};

export const BUDGET_STEPS: StepScreen = {
  name: 'the Budget page',
  unit: 'month',
  pathWithoutQuery: BUDGET_PATH,
  navigations: BUDGET_NAVIGATIONS,
  path: ([month]) => budgetPath(month),
  query: ([month]) => ({ month }),
  fields: [monthField],
  expectRange: (page, [month]) => expectBudgetMonth(page, month),
};

export const DAY_STEP_SCREENS: readonly StepScreen[] = [ENTRY_SEARCH_STEPS, INCOME_STATEMENT_STEPS];

export const RANGE_STEP_SCREENS: readonly StepScreen[] = [...DAY_STEP_SCREENS, TREND_STEPS];

export const STEP_SCREENS: readonly StepScreen[] = [...RANGE_STEP_SCREENS, BUDGET_STEPS];

export const PREVIOUS_PERIOD: Readonly<Record<Language, string>> = {
  en: 'Previous period',
  ko: '\uC774\uC804 \uAE30\uAC04',
  ja: '\u524D\u306E\u671F\u9593',
};

export const NEXT_PERIOD: Readonly<Record<Language, string>> = {
  en: 'Next period',
  ko: '\uB2E4\uC74C \uAE30\uAC04',
  ja: '\u6B21\u306E\u671F\u9593',
};

export const previousPeriod = (page: Page, language: Language = 'en'): Locator =>
  searchForm(page).getByRole('button', { name: PREVIOUS_PERIOD[language], exact: true });

export const nextPeriod = (page: Page, language: Language = 'en'): Locator =>
  searchForm(page).getByRole('button', { name: NEXT_PERIOD[language], exact: true });

export async function openRange(page: Page, screen: StepScreen, range: Range): Promise<void> {
  await page.goto(screen.path(range));
  await waitUntilHydrated(page);
  await screen.expectRange(page, range);
}

export async function expectShown(page: Page, screen: StepScreen, range: Range): Promise<void> {
  await expect(page).toHaveURL(withQuery(screen.pathWithoutQuery, screen.query(range)));
  await screen.expectRange(page, range);
}

export async function step(page: Page, button: Locator, screen: StepScreen, range: Range): Promise<void> {
  await button.click();
  await expectShown(page, screen, range);
}

export async function fillRange(page: Page, screen: StepScreen, range: Range): Promise<void> {
  for (const [index, field] of screen.fields.entries()) {
    const value = range[index] ?? '';
    await field(page).fill(shownDay(value));
  }
}

export async function expectBothEnabled(page: Page): Promise<void> {
  await expect(previousPeriod(page)).toBeEnabled();
  await expect(nextPeriod(page)).toBeEnabled();
}

export async function expectBothDisabled(page: Page): Promise<void> {
  await expect(previousPeriod(page)).toBeDisabled();
  await expect(nextPeriod(page)).toBeDisabled();
}
