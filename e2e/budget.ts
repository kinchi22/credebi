import { expect, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN, boxOf, type Box } from './accounts';
import { shownDay } from './day-input';
import { maybeFixedName, namedTable, reportRow } from './report-tables';
import { BUDGET_PATH, INCOME_STATEMENT_PATH, rangePath, submitAndAwaitQuery, withQuery } from './routes';
import { signIn } from './session';
import { colourOf } from './colour';
import { sidebar } from './sidebar';
import { CANCEL_NAME } from './dialog';
import { expectFormTakesInput } from './loading-indicator';

export const MAY = '2026-05';

export const JUNE = '2026-06';

export const JULY = '2026-07';

export const IN_MAY = '2026-05-15';

export const IN_JUNE = '2026-06-15';

export const NO_PERCENTAGE = '\u2014';

export const REVENUE_BAR = 'rgb(85, 125, 16)';

export const SURFACE = 'rgb(255, 255, 255)';

export const NO_FILL = 'rgba(0, 0, 0, 0)';

export const budgetPath = (from: string, to: string = from): string => rangePath(BUDGET_PATH, from, to);

export async function expectBudgetPeriod(page: Page, from: string, to: string = from): Promise<void> {
  await expect(budgetFrom(page)).toHaveValue(shownDay(from));
  await expect(budgetTo(page)).toHaveValue(shownDay(to));
}

export const SUMMARY_TABLE = 'Summary';
export const EXPENSES_TABLE = 'Expenses';
export const BUDGET_COLUMN = 'Budget';

export type BudgetTableName = typeof SUMMARY_TABLE | typeof EXPENSES_TABLE | 'Revenue';

export type BudgetColumn = typeof BUDGET_COLUMN | 'Actual' | 'Difference' | 'Percentage' | 'Last month';

export type BudgetRow = readonly [
  name: string,
  budget: string,
  actual: string,
  difference: string,
  percentage: string,
];

export const main = (page: Page): Locator => page.getByRole('main');

export const BUDGET_PERIOD_FORM_NAMES = {
  en: 'Budget period',
  ko: '\uC608\uC0B0 \uAE30\uAC04',
  ja: '\u4E88\u7B97\u306E\u671F\u9593',
} as const;

export const FROM_MONTH = 'From month';
export const TO_MONTH = 'To month';

export const BUDGET_NOT_SHOWN_PHRASE = 'budget was not shown';

export const periodForm = (page: Page): Locator =>
  page.getByRole('form', { name: BUDGET_PERIOD_FORM_NAMES.en, exact: true });

export const budgetFrom = (page: Page): Locator =>
  periodForm(page).getByLabel(FROM_MONTH, { exact: true });

export const budgetTo = (page: Page): Locator =>
  periodForm(page).getByLabel(TO_MONTH, { exact: true });

export const showButton = (page: Page): Locator =>
  periodForm(page).getByRole('button', { name: 'Show', exact: true });

export async function showBudgetPeriod(page: Page, from: string, to: string = from): Promise<void> {
  await budgetFrom(page).fill(from);
  await budgetTo(page).fill(to);
  await submitAndAwaitQuery(page, periodForm(page), showButton(page));
}

export const budgetTable = (page: Page, name: BudgetTableName): Locator => namedTable(page, name);

export const budgetRow = (page: Page, table: BudgetTableName, name: string): Locator =>
  reportRow(budgetTable(page, table), name);

export const budgetBar = (row: Locator): Locator => row.getByTestId('budget-bar').filter({ visible: true });

export const barPart = (row: Locator, name: 'track' | 'actual' | 'over' | 'mark'): Locator =>
  row.getByTestId(`budget-bar-${name}`).filter({ visible: true });

export const rightEdge = (box: Box): number => box.x + box.width;

export async function actualEnd(row: Locator): Promise<number> {
  await expect(barPart(row, 'actual').or(barPart(row, 'over')).first()).toBeVisible();
  const boxes = await Promise.all(
    (await barPart(row, 'actual').or(barPart(row, 'over')).all()).map((each) => boxOf(each, 'the actual bar')),
  );
  return Math.max(...boxes.map(rightEdge));
}

export async function barLengths(row: Locator): Promise<{ readonly budget: number; readonly actual: number }> {
  const origin = (await boxOf(budgetBar(row), 'the bar')).x;
  const track = await boxOf(barPart(row, 'track'), 'the track');
  return { budget: rightEdge(track) - origin, actual: (await actualEnd(row)) - origin };
}

export async function figureCell(table: Locator, row: string, column: BudgetColumn): Promise<Locator> {
  const headers = table.getByRole('columnheader');
  await expect(table.getByRole('columnheader', { name: column, exact: true })).toHaveCount(1);
  const index = await headers.evaluateAll(
    (elements: readonly { readonly textContent: string | null }[], wanted) =>
      elements.findIndex((element) => element.textContent?.trim() === wanted),
    column,
  );
  const found = reportRow(table, row);
  return found.getByRole('rowheader').or(found.getByRole('cell')).nth(index);
}

export async function expectFigure(table: Locator, row: string, column: BudgetColumn, figure: string): Promise<void> {
  await expect(await figureCell(table, row, column), `${column} of ${row}`).toHaveAccessibleName(figure);
}

export async function expectFigures(table: Locator, rows: readonly BudgetRow[]): Promise<void> {
  for (const [name, budget, actual, difference, percentage] of rows) {
    await expectFigure(table, name, BUDGET_COLUMN, budget);
    await expectFigure(table, name, 'Actual', actual);
    await expectFigure(table, name, 'Difference', difference);
    await expectFigure(table, name, 'Percentage', percentage);
  }
}

export const allVariableParts = (
  [, budget, actual, difference, percentage]: BudgetRow,
  [fixed, variable]: readonly [fixed: string, variable: string],
): readonly BudgetRow[] => [
  [fixed, '0', '0', '0', NO_PERCENTAGE],
  [variable, budget, actual, difference, percentage],
];

export const withAllVariableParts = ([revenue, expense, net]: readonly BudgetRow[]): readonly BudgetRow[] => {
  if (revenue === undefined || expense === undefined || net === undefined) {
    throw new Error('the summary has a revenue, an expense and a Net income row');
  }
  return [
    revenue,
    ...allVariableParts(revenue, ['Fixed revenue', 'Variable revenue']),
    expense,
    ...allVariableParts(expense, ['Fixed expenses', 'Variable expenses']),
    net,
  ];
};

export async function expectBudgetTable(
  page: Page,
  name: BudgetTableName,
  rows: readonly BudgetRow[],
): Promise<void> {
  const table = budgetTable(page, name);
  await expect(table.getByRole('rowheader')).toHaveText(rows.map(([label]) => label));
  await expectFigures(table, rows);
}

export async function shownFigure(
  table: Locator,
  row: string,
  column: BudgetColumn,
  figure: string,
): Promise<Locator> {
  const cell = await figureCell(table, row, column);
  return cell.getByText(figure, { exact: true }).filter({ visible: true }).first();
}

export type RowAgainstBar = readonly [
  table: BudgetTableName,
  name: string,
  difference: string,
  percentage: string,
  barColour: string,
];

type Filled = {
  readonly tagName: string;
  readonly parentElement: Filled | null;
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Filled) => { readonly backgroundColor: string } } | null;
  };
};

export const fillBehind = (text: Locator): Promise<string> =>
  text.evaluate((element: Filled, none: string) => {
    let each: Filled | null = element;
    while (each !== null) {
      const fill = each.ownerDocument.defaultView?.getComputedStyle(each).backgroundColor ?? none;
      if (fill !== none || each.tagName === 'TD') return fill;
      each = each.parentElement;
    }
    return none;
  }, NO_FILL);

export async function expectNotPast(page: Page, rows: readonly RowAgainstBar[]): Promise<void> {
  for (const [table, name, difference, percentage, barColour] of rows) {
    const amount = await shownFigure(budgetTable(page, table), name, 'Difference', difference);
    expect(await colourOf(amount), `the difference of ${name}`).not.toBe(barColour);
    const share = await shownFigure(budgetTable(page, table), name, 'Percentage', percentage);
    expect([barColour, SURFACE], `the percentage of ${name}`).not.toContain(await colourOf(share));
    expect(await fillBehind(share), `the fill behind the percentage of ${name}`).toBe(NO_FILL);
  }
}

export const planButton = (page: Page): Locator =>
  main(page)
    .getByRole('button', { name: 'Plan budget', exact: true })
    .or(main(page).getByRole('link', { name: 'Plan budget', exact: true }));

export const planLinks = (page: Page): Locator => main(page).locator('a[href^="/budget/plan"]');

export const saveButton = (page: Page): Locator =>
  main(page).getByRole('button', { name: 'Save', exact: true });

export const cancelButton = (page: Page): Locator =>
  main(page)
    .getByRole('button', { name: CANCEL_NAME, exact: true })
    .or(main(page).getByRole('link', { name: CANCEL_NAME, exact: true }));

export const fillButton = (page: Page): Locator =>
  main(page).getByRole('button', { name: 'Fill from last month', exact: true });

export const amountField = (page: Page, account: string): Locator =>
  main(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: maybeFixedName(account) }) })
    .getByRole('textbox');

export type Amounts = Readonly<Record<string, string>>;

export async function expectView(page: Page, month: string): Promise<void> {
  await expect(page).toHaveURL(withQuery(BUDGET_PATH, { from: month, to: month }));
  await expect(planButton(page)).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
}

export async function openPlan(page: Page, month: string): Promise<void> {
  await page.goto(budgetPath(month));
  await planButton(page).click();
  await expectFormTakesInput(saveButton(page));
}

export async function fillAmounts(page: Page, amounts: Amounts): Promise<void> {
  for (const [account, amount] of Object.entries(amounts)) {
    await amountField(page, account).fill(amount);
  }
}

export async function savePlan(page: Page, month: string): Promise<void> {
  await saveButton(page).click();
  await expectView(page, month);
}

export async function planBudget(page: Page, month: string, amounts: Amounts): Promise<void> {
  await openPlan(page, month);
  await fillAmounts(page, amounts);
  await savePlan(page, month);
}

export const shownAmount = (amount: number): RegExp =>
  amount === 0
    ? /^0?$/
    : new RegExp(`^${amount.toLocaleString('en-US').replaceAll(',', ',?')}$`);

export async function expectAmounts(page: Page, amounts: Readonly<Record<string, number>>): Promise<void> {
  for (const [account, amount] of Object.entries(amounts)) {
    await expect(amountField(page, account), `the amount of ${account}`).toHaveValue(shownAmount(amount));
  }
}

export async function signInForBudget(page: Page): Promise<void> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
}

export async function planAddress(page: Page, month: string): Promise<string> {
  await openPlan(page, month);
  return page.url();
}

type Leaver = {
  readonly name: string;
  readonly leave: (page: Page) => Promise<void>;
  readonly arrive: (page: Page) => Promise<void>;
};

const atView = (page: Page): Promise<void> => expectView(page, JUNE);

export const LEAVERS: readonly Leaver[] = [
  { name: CANCEL_NAME, leave: (page) => cancelButton(page).click(), arrive: atView },
  {
    name: 'a Sidebar link',
    leave: (page) => sidebar(page).getByRole('link', { name: 'Income statement', exact: true }).click(),
    arrive: (page) => expect(page).toHaveURL((url) => url.pathname === INCOME_STATEMENT_PATH),
  },
  {
    name: 'the back button',
    leave: async (page: Page): Promise<void> => {
      await page.evaluate('window.history.back()');
    },
    arrive: atView,
  },
];
