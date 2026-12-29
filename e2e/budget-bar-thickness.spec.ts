import { expect, test, type Locator, type Page } from '@playwright/test';
import { addAccount, addGroup, BOOKS_OPEN, bottom, boxOf, type Box } from './accounts';
import {
  barPart,
  budgetPath,
  budgetRow,
  budgetTable,
  figureCell,
  IN_JUNE,
  JUNE,
  planBudget,
  signInForBudget,
  type BudgetTableName,
} from './budget';
import { added, memoOf, postEntries } from './entries';
import { earned, spent } from './income-statement';
import { collapseGroup } from './report-tables';
import { PHONE, WIDE } from './viewport';

const TOLERANCE = 0.5;

const WIDTHS = [
  ['on a wide screen', WIDE],
  ['on a phone', PHONE],
] as const;

type Named = readonly [table: BudgetTableName, name: string];

const GROUPS = [
  ['Expenses', 'Living expenses'],
  ['Revenue', 'Pay'],
] as const satisfies readonly Named[];

const SUMS: readonly Named[] = [
  ['Summary', 'Total revenue'],
  ['Summary', 'Total expenses'],
  ['Summary', 'Net income'],
];

type ShownAccount = readonly [table: BudgetTableName, name: string, budget: string, actual: string];

const WITHIN: ShownAccount = ['Expenses', 'Food', '40,000', '30,000'];
const PAST: ShownAccount = ['Expenses', 'Transportation', '10,000', '18,000'];
const UNUSED: ShownAccount = ['Expenses', 'Other living expenses', '20,000', '0'];
const UNGROUPED: ShownAccount = ['Expenses', 'Rent', '70,000', '50,000'];
const GROUPED_REVENUE: ShownAccount = ['Revenue', 'Wages', '500,000', '300,000'];
const UNGROUPED_REVENUE: ShownAccount = ['Revenue', 'Salary', '1,000,000', '900,000'];

const ACCOUNTS = [WITHIN, PAST, UNUSED, UNGROUPED, GROUPED_REVENUE, UNGROUPED_REVENUE] as const;

async function showBudget(page: Page): Promise<void> {
  await signInForBudget(page);
  await addAccount(page, 'Expenses', { name: 'Rent', activeFrom: BOOKS_OPEN });
  await addGroup(page, 'Revenue', { name: 'Pay' });
  await addAccount(page, 'Revenue', { name: 'Wages', group: 'Pay', activeFrom: BOOKS_OPEN });
  await postEntries(page, [
    spent(IN_JUNE, memoOf('Market'), '30000'),
    spent(IN_JUNE, memoOf('Fare'), '18000', 'Transportation'),
    spent(IN_JUNE, memoOf('Rent'), '50000', added('Rent')),
    earned(IN_JUNE, memoOf('Pay'), '900000'),
    earned(IN_JUNE, memoOf('Wages'), '300000', added('Wages')),
  ]);
  await planBudget(page, JUNE, {
    Food: '40000',
    Transportation: '10000',
    'Other living expenses': '20000',
    Rent: '70000',
    Salary: '1000000',
    Wages: '500000',
  });
  await page.goto(budgetPath(JUNE));
}

const rowOf = (page: Page, [table, name]: Named | ShownAccount): Locator => budgetRow(page, table, name);

async function trackOf(page: Page, named: Named | ShownAccount): Promise<Box> {
  return boxOf(barPart(rowOf(page, named), 'track'), `the bar of ${named[1]}`);
}

async function barHeight(page: Page, named: Named | ShownAccount): Promise<number> {
  const { height } = await trackOf(page, named);
  const row = rowOf(page, named);
  for (const filled of await barPart(row, 'actual').or(barPart(row, 'over')).all()) {
    const box = await boxOf(filled, `the filled part of ${named[1]}`);
    expect(Math.abs(box.height - height), `the parts of the bar of ${named[1]} are as tall as each other`).toBeLessThanOrEqual(
      TOLERANCE,
    );
  }
  expect(height, `the bar of ${named[1]} has a height`).toBeGreaterThan(0);
  return height;
}

async function expectAsTall(page: Page, named: Named | ShownAccount, as: Named | ShownAccount): Promise<void> {
  const difference = (await barHeight(page, named)) - (await barHeight(page, as));
  expect(Math.abs(difference), `the bar of ${named[1]} is as tall as that of ${as[1]}`).toBeLessThanOrEqual(TOLERANCE);
}

async function expectWithinBar(page: Page, account: ShownAccount, column: 'Budget' | 'Actual'): Promise<void> {
  const [table, name, budget, actual] = account;
  const figure = column === 'Budget' ? budget : actual;
  const bar = await trackOf(page, account);
  const cell = await figureCell(budgetTable(page, table), name, column);
  const shown = cell.getByText(figure, { exact: true }).filter({ visible: true });
  await expect(shown.first(), `${figure} of ${name}`).toBeVisible();
  for (const each of await shown.all()) {
    const text = await boxOf(each, `${figure} of ${name}`);
    expect(text.y, `the top of ${figure} of ${name}`).toBeGreaterThanOrEqual(bar.y - TOLERANCE);
    expect(bottom(text), `the bottom of ${figure} of ${name}`).toBeLessThanOrEqual(bottom(bar) + TOLERANCE);
  }
}

async function markReach(page: Page, named: Named | ShownAccount): Promise<{ readonly above: number; readonly below: number }> {
  const bar = await trackOf(page, named);
  const mark = await boxOf(barPart(rowOf(page, named), 'mark'), `the mark of ${named[1]}`);
  return { above: bar.y - mark.y, below: bottom(mark) - bottom(bar) };
}

test("draws an Account group's bar taller than the bars of its Accounts, in Expenses and in Revenue", async ({ page }) => {
  test.slow();
  await showBudget(page);
  const [expenses, revenue] = GROUPS;

  for (const [where, viewport] of WIDTHS) {
    await page.setViewportSize(viewport);
    for (const [group, accounts] of [
      [expenses, [WITHIN, PAST, UNUSED]],
      [revenue, [GROUPED_REVENUE]],
    ] as const) {
      for (const account of accounts) {
        expect(await barHeight(page, group), `the bar of ${group[1]} over that of ${account[1]} ${where}`).toBeGreaterThan(
          (await barHeight(page, account)) + TOLERANCE,
        );
      }
    }
  }
});

test("draws every Account's bar at one height, in an Account group or not, within its Budget, past it or with an actual of 0", async ({ page }) => {
  test.slow();
  await showBudget(page);

  for (const [, viewport] of WIDTHS) {
    await page.setViewportSize(viewport);
    await expect(barPart(rowOf(page, PAST), 'over')).toHaveCount(1);
    await expect(barPart(rowOf(page, UNUSED), 'track')).toHaveCount(1);
    await expect(barPart(rowOf(page, UNUSED), 'actual')).toHaveCount(0);
    for (const account of ACCOUNTS) {
      await expectAsTall(page, account, WITHIN);
    }
  }
});

test("draws the Summary's bars as tall as an Account group's, collapsed or expanded", async ({ page }) => {
  test.slow();
  await showBudget(page);
  const expanded = new Map<string, number>();

  for (const [where, viewport] of WIDTHS) {
    await page.setViewportSize(viewport);
    for (const group of GROUPS) {
      expanded.set(`${group[1]} ${where}`, await barHeight(page, group));
      for (const sum of SUMS) {
        await expectAsTall(page, sum, group);
      }
    }
  }

  await page.setViewportSize(WIDE);
  for (const [table, name] of GROUPS) {
    await collapseGroup(budgetTable(page, table), name);
  }

  for (const [where, viewport] of WIDTHS) {
    await page.setViewportSize(viewport);
    await expect(rowOf(page, WITHIN)).toBeHidden();
    await expect(rowOf(page, GROUPED_REVENUE)).toBeHidden();
    for (const group of GROUPS) {
      const before = expanded.get(`${group[1]} ${where}`) ?? Number.NaN;
      expect(
        Math.abs((await barHeight(page, group)) - before),
        `the bar of ${group[1]} is as tall collapsed as expanded ${where}`,
      ).toBeLessThanOrEqual(TOLERANCE);
    }
  }
});

test("keeps the figures on an Account's bar within its height, the Budget mark reaching as far past it as past a group's", async ({ page }) => {
  test.slow();
  await showBudget(page);

  await page.setViewportSize(WIDE);
  for (const account of ACCOUNTS) {
    await expectWithinBar(page, account, 'Actual');
  }
  for (const [group, account] of [
    [GROUPS[0], WITHIN],
    [GROUPS[0], PAST],
    [GROUPS[0], UNGROUPED],
    [GROUPS[1], GROUPED_REVENUE],
    [GROUPS[1], UNGROUPED_REVENUE],
  ] as const) {
    const past = await markReach(page, group);
    const reach = await markReach(page, account);
    for (const side of ['above', 'below'] as const) {
      expect(past[side], `the mark of ${group[1]} reaches ${side} its bar`).toBeGreaterThan(0);
      expect(
        Math.abs(reach[side] - past[side]),
        `the mark reaches as far ${side} the bar of ${account[1]} as that of ${group[1]}`,
      ).toBeLessThanOrEqual(TOLERANCE);
    }
  }

  await page.setViewportSize(PHONE);
  for (const account of ACCOUNTS) {
    await expectWithinBar(page, account, 'Budget');
    await expectWithinBar(page, account, 'Actual');
  }
});
