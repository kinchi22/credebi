import { expect, test, type Page, type ViewportSize } from '@playwright/test';
import {
  accountType,
  addAccount,
  addAccounts,
  addGroup,
  type Box,
  bottom,
  boxOf,
  drag,
  accountsSection,
  expectOrder,
  grip,
  remove,
  row,
  showSettings,
} from './accounts';
import { type AccountType, ACCOUNT_TYPES } from './entries';
import { signIn } from './session';
import { JUST_BELOW_SPLIT, PHONE, WIDE, WIDE_BELOW_SPLIT, expectNoSidewaysScroll, waitFrames } from './viewport';

const ONE_COLUMN: readonly { readonly at: string; readonly size: ViewportSize }[] = [
  { at: 'at 390px', size: PHONE },
  { at: 'at 1279px', size: JUST_BELOW_SPLIT },
  { at: 'at 1024px', size: WIDE_BELOW_SPLIT },
];

const EVERY_VIEWPORT = [...ONE_COLUMN.map((viewport) => ({ ...viewport, twoColumns: false })), { at: 'at 1280px', size: WIDE, twoColumns: true }] as const;

const TOLERANCE = 1;

const GAP = 16;

const SETTLED_FRAMES = 12;

const CARD = 'Credit card payable';

async function showAt(page: Page, size: ViewportSize): Promise<void> {
  await page.setViewportSize(size);
  await showSettings(page);
}

async function typeBoxes(page: Page): Promise<Readonly<Record<AccountType, Box>>> {
  const boxes = await Promise.all(
    ACCOUNT_TYPES.map(async (type) => [type, await boxOf(accountType(page, type), `the ${type} Account type`)] as const),
  );
  return Object.fromEntries(boxes) as Record<AccountType, Box>;
}

async function expectOneColumn(page: Page): Promise<void> {
  const boxes = await typeBoxes(page);
  for (const [index, type] of ACCOUNT_TYPES.entries()) {
    const box = boxes[type];
    expect(box.x, `${type} is in the column of Assets`).toBeCloseTo(boxes.Assets.x, 0);
    expect(box.width, `${type} is as wide as Assets`).toBeCloseTo(boxes.Assets.width, 0);
    const above = ACCOUNT_TYPES[index - 1];
    if (above !== undefined) {
      expect(box.y, `${type} is below ${above}`).toBeGreaterThanOrEqual(bottom(boxes[above]) - TOLERANCE);
    }
  }
}

async function expectTwoColumns(page: Page): Promise<void> {
  const { Assets, Liabilities, Equity, Revenue, Expenses } = await typeBoxes(page);
  expect(Assets.x + Assets.width, 'Assets is left of Liabilities').toBeLessThanOrEqual(Liabilities.x + TOLERANCE);
  expect(Math.abs(Assets.y - Liabilities.y), 'Assets and Liabilities tops are level').toBeLessThanOrEqual(TOLERANCE);
  for (const [type, box] of [['Liabilities', Liabilities], ['Equity', Equity], ['Expenses', Expenses], ['Revenue', Revenue]] as const) {
    expect(Math.abs(box.width - Assets.width), `${type} is as wide as Assets`).toBeLessThanOrEqual(TOLERANCE);
  }
  expect(Math.abs(Equity.x - Liabilities.x), 'Equity is in the column of Liabilities').toBeLessThanOrEqual(TOLERANCE);
  expect(Math.abs(Equity.y - (bottom(Liabilities) + GAP)), 'Equity is directly below Liabilities').toBeLessThanOrEqual(TOLERANCE);
  expect(Expenses.x + Expenses.width, 'Expenses is left of Revenue').toBeLessThanOrEqual(Revenue.x + TOLERANCE);
  expect(Math.abs(Expenses.x - Assets.x), 'Expenses is in the column of Assets').toBeLessThanOrEqual(TOLERANCE);
  expect(Math.abs(Revenue.x - Liabilities.x), 'Revenue is in the column of Liabilities').toBeLessThanOrEqual(TOLERANCE);
  expect(Math.abs(Expenses.y - Revenue.y), 'Expenses and Revenue tops are level').toBeLessThanOrEqual(TOLERANCE);
  const upperEnd = Math.max(bottom(Assets), bottom(Equity));
  expect(Math.abs(Expenses.y - (upperEnd + GAP)), 'Expenses starts below the taller upper column').toBeLessThanOrEqual(TOLERANCE);
  expect(Math.abs(Revenue.y - (upperEnd + GAP)), 'Revenue starts below the taller upper column').toBeLessThanOrEqual(TOLERANCE);
}

for (const { at, size } of ONE_COLUMN) {
  test(`lays the five Account types out in one column in the order Assets, Liabilities, Equity, Revenue, Expenses, ${at}`, async ({ page }) => {
    await signIn(page);
    await showAt(page, size);

    await expectOneColumn(page);
  });
}

test('puts Assets left of Liabilities with Equity directly below, and Expenses left of Revenue below the taller upper column, in two equal columns at 1280px', async ({ page }) => {
  await signIn(page);
  await showAt(page, WIDE);

  await expectTwoColumns(page);
});

test('keeps the placement when Assets is much taller than Liabilities and Equity together, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccounts(page, 'Assets', Array.from({ length: 12 }, (_, index) => `Asset ${String(index + 1)}`));
  await showAt(page, WIDE);

  const { Assets, Liabilities, Equity } = await typeBoxes(page);
  expect(Assets.height, 'Assets is much taller than Liabilities and Equity together').toBeGreaterThan(
    Liabilities.height + GAP + Equity.height + 100,
  );
  await expectTwoColumns(page);
});

test('keeps the placement when Assets is much shorter than Liabilities and Equity together, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccounts(page, 'Liabilities', Array.from({ length: 6 }, (_, index) => `Debt ${String(index + 1)}`));
  await addAccounts(page, 'Equity', Array.from({ length: 6 }, (_, index) => `Capital ${String(index + 1)}`));
  await showAt(page, WIDE);

  const { Assets, Liabilities, Equity } = await typeBoxes(page);
  expect(Liabilities.height + GAP + Equity.height, 'Assets is much shorter than Liabilities and Equity together').toBeGreaterThan(
    Assets.height + 100,
  );
  await expectTwoColumns(page);
});

test('keeps an empty Account type, its Band and its add controls in its place, at 1280px', async ({ page }) => {
  await signIn(page);
  await showSettings(page);
  await remove(page, 'Revenue', 'Salary');
  await remove(page, 'Liabilities', CARD);
  await showAt(page, WIDE);

  for (const type of ['Revenue', 'Liabilities'] as const) {
    const empty = accountType(page, type);
    await expect(empty).toBeVisible();
    await expect(empty.getByText(type, { exact: true })).toBeVisible();
    await expect(empty.getByRole('button', { name: 'Add account', exact: true })).toBeVisible();
    await expect(empty.getByRole('button', { name: 'Add group', exact: true })).toBeVisible();
  }
  await expectTwoColumns(page);
});

const LONG_NAME = 'W'.repeat(40);

const LONG_DESCRIPTION = Array.from({ length: 24 }, () => 'lengthy').join(' ');

for (const { at, size, twoColumns } of EVERY_VIEWPORT) {
  test(`keeps every row's Edit and Delete within the row's column, and the page from scrolling sideways, with long names and descriptions, ${at}`, async ({ page }) => {
    test.slow();
    await signIn(page);
    const names: readonly (readonly [AccountType, string, string])[] = ACCOUNT_TYPES.map((type, index) => [
      type,
      `${String(index)}${LONG_NAME.slice(1)}`,
      `G${String(index)}${LONG_NAME.slice(2)}`,
    ]);
    for (const [type, name, groupName] of names) {
      await addGroup(page, type, { name: groupName, description: LONG_DESCRIPTION });
      await addAccount(page, type, { name, description: LONG_DESCRIPTION, group: groupName });
    }
    await showAt(page, size);
    if (twoColumns) await expectTwoColumns(page);

    for (const [type, name, groupName] of names) {
      const column = await boxOf(accountType(page, type), `the ${type} Account type`);
      for (const rowName of [name, groupName]) {
        for (const action of ['Edit', 'Delete']) {
          const control = await boxOf(
            row(accountType(page, type), rowName).getByRole('button', { name: action, exact: true }).first(),
            `${action} of ${rowName}`,
          );
          expect(control.x, `${action} of ${rowName} starts within ${type}`).toBeGreaterThanOrEqual(column.x - TOLERANCE);
          expect(control.x + control.width, `${action} of ${rowName} ends within ${type}`).toBeLessThanOrEqual(
            column.x + column.width + TOLERANCE,
          );
        }
      }
    }
    await expectNoSidewaysScroll(page);
  });
}

async function expectAfterReload(
  page: Page,
  orders: readonly (readonly [AccountType, readonly string[]])[],
): Promise<void> {
  await expect(async () => {
    await page.reload();
    for (const [type, names] of orders) {
      await expectOrder(accountType(page, type), names);
    }
  }).toPass({ timeout: 15_000 });
}

async function expectUnmovedAfterReload(
  page: Page,
  orders: readonly (readonly [AccountType, readonly string[]])[],
): Promise<void> {
  await waitFrames(page, SETTLED_FRAMES);
  await expect(accountsSection(page)).not.toHaveAttribute('aria-busy', 'true');
  for (const [type, names] of orders) {
    await expectOrder(accountType(page, type), names);
  }
  await expectAfterReload(page, orders);
}

test('reorders within an Account type by dragging at 1280px and keeps the order after a reload', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccount(page, 'Liabilities', { name: 'Wallet' });
  await showAt(page, WIDE);
  const liabilities = accountType(page, 'Liabilities');
  await expectOrder(liabilities, [CARD, 'Wallet']);

  await drag(page, grip(liabilities, 'Wallet'), grip(liabilities, CARD));

  await expectAfterReload(page, [['Liabilities', ['Wallet', CARD]]]);
});

test('refuses a drop into the Account type beside or below the dragged one, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccount(page, 'Assets', { name: 'Purse' });
  await showAt(page, WIDE);
  const assets = accountType(page, 'Assets');
  const liabilities = accountType(page, 'Liabilities');
  const equity = accountType(page, 'Equity');
  const assetsOrder = ['Cash and deposits', 'Cash', 'Bank deposits', 'Purse'];
  await expectOrder(assets, assetsOrder);

  await drag(page, grip(assets, 'Purse'), grip(liabilities, CARD));
  await expectUnmovedAfterReload(page, [
    ['Assets', assetsOrder],
    ['Liabilities', [CARD]],
  ]);

  await drag(page, grip(liabilities, CARD), grip(equity, 'Opening balance equity'));
  await expectUnmovedAfterReload(page, [
    ['Liabilities', [CARD]],
    ['Equity', ['Opening balance equity']],
  ]);

  const revenue = accountType(page, 'Revenue');
  const expenses = accountType(page, 'Expenses');
  await drag(page, grip(revenue, 'Salary'), grip(expenses, 'Food'));
  await expectUnmovedAfterReload(page, [['Revenue', ['Salary']]]);
});

test('keeps the reading and focus order Assets, Liabilities, Equity, Revenue, Expenses at 1280px', async ({ page }) => {
  await signIn(page);
  await showAt(page, WIDE);
  const addAccountButtons = accountsSection(page).getByRole('button', { name: 'Add account', exact: true });
  await expect(addAccountButtons).toHaveCount(ACCOUNT_TYPES.length);

  await addAccountButtons.first().focus();
  const visited: AccountType[] = [];
  for (let presses = 0; presses < 200 && visited.length < ACCOUNT_TYPES.length; presses += 1) {
    for (const type of ACCOUNT_TYPES) {
      const holdsFocus = (await accountType(page, type).locator(':focus').count()) > 0;
      if (holdsFocus && !visited.includes(type)) visited.push(type);
    }
    await page.keyboard.press('Tab');
  }
  expect(visited).toEqual([...ACCOUNT_TYPES]);
});
