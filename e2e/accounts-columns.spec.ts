import { expect, test, type Page, type ViewportSize } from '@playwright/test';
import {
  accountType,
  addAccount,
  addAccounts,
  addGroup,
  type Box,
  bottom,
  boxOf,
  centre,
  dragTo,
  expectOrder,
  grip,
  remove,
  row,
  showSettings,
} from './accounts';
import { type AccountType, ACCOUNT_TYPES } from './entries';
import { signIn } from './session';
import { PHONE, WIDE, WIDE_BELOW_SPLIT } from './viewport';

const ONE_COLUMN: readonly { readonly at: string; readonly size: ViewportSize }[] = [
  { at: 'at 390px', size: PHONE },
  { at: 'at 1279px', size: { width: 1279, height: 720 } },
  { at: 'at 1024px', size: WIDE_BELOW_SPLIT },
];

const EVERY_VIEWPORT = [...ONE_COLUMN, { at: 'at 1280px', size: WIDE }] as const;

const LEVEL = 1;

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
      expect(box.y, `${type} is below ${above}`).toBeGreaterThanOrEqual(bottom(boxes[above]) - LEVEL);
    }
  }
}

async function expectTwoColumns(page: Page): Promise<void> {
  const { Assets, Liabilities, Equity, Revenue, Expenses } = await typeBoxes(page);
  expect(Assets.x + Assets.width, 'Assets is left of Liabilities').toBeLessThanOrEqual(Liabilities.x + LEVEL);
  expect(Math.abs(Assets.y - Liabilities.y), 'Assets and Liabilities tops are level').toBeLessThanOrEqual(LEVEL);
  expect(Math.abs(Equity.x - Liabilities.x), 'Equity is in the column of Liabilities').toBeLessThanOrEqual(LEVEL);
  expect(Equity.y, 'Equity is below Liabilities').toBeGreaterThanOrEqual(bottom(Liabilities) - LEVEL);
  expect(Expenses.x + Expenses.width, 'Expenses is left of Revenue').toBeLessThanOrEqual(Revenue.x + LEVEL);
  expect(Math.abs(Expenses.x - Assets.x), 'Expenses is in the column of Assets').toBeLessThanOrEqual(LEVEL);
  expect(Math.abs(Revenue.x - Liabilities.x), 'Revenue is in the column of Liabilities').toBeLessThanOrEqual(LEVEL);
  expect(Math.abs(Expenses.y - Revenue.y), 'Expenses and Revenue tops are level').toBeLessThanOrEqual(LEVEL);
  const upperEnd = Math.max(bottom(Assets), bottom(Equity));
  expect(Expenses.y, 'Expenses is below the taller upper column').toBeGreaterThanOrEqual(upperEnd - LEVEL);
  expect(Revenue.y, 'Revenue is below the taller upper column').toBeGreaterThanOrEqual(upperEnd - LEVEL);
}

async function expectNoOverflow(page: Page, size: ViewportSize): Promise<void> {
  const scrollWidth = Number(await page.evaluate('document.documentElement.scrollWidth'));
  expect(scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(size.width);
}

for (const { at, size } of ONE_COLUMN) {
  test(`lays the five Account types out in one column in the order Assets, Liabilities, Equity, Revenue, Expenses, ${at}`, async ({ page }) => {
    await signIn(page);
    await showAt(page, size);

    await expectOneColumn(page);
  });
}

test('puts Assets left of Liabilities with their tops level, and Equity below Liabilities, in two equal columns at 1280px', async ({ page }) => {
  await signIn(page);
  await showAt(page, WIDE);

  const { Assets, Liabilities, Equity } = await typeBoxes(page);
  expect(Assets.x + Assets.width).toBeLessThanOrEqual(Liabilities.x + LEVEL);
  expect(Math.abs(Assets.y - Liabilities.y)).toBeLessThanOrEqual(LEVEL);
  expect(Math.abs(Equity.x - Liabilities.x)).toBeLessThanOrEqual(LEVEL);
  expect(Equity.y).toBeGreaterThanOrEqual(bottom(Liabilities) - LEVEL);
  expect(Math.abs(Liabilities.width - Assets.width)).toBeLessThanOrEqual(LEVEL);
});

test('puts Expenses left of Revenue with their tops level, both below the taller upper column, at 1280px', async ({ page }) => {
  await signIn(page);
  await showAt(page, WIDE);

  await expectTwoColumns(page);
});

test('keeps the placement when Assets is much taller than Liabilities and Equity together, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccounts(page, 'Assets', Array.from({ length: 12 }, (_, index) => `Asset ${String(index + 1)}`));
  await showAt(page, WIDE);

  const { Assets, Equity } = await typeBoxes(page);
  expect(bottom(Assets), 'Assets is the taller column').toBeGreaterThan(bottom(Equity) + 100);
  await expectTwoColumns(page);
});

test('keeps the placement when Assets is much shorter than Liabilities and Equity together, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccounts(page, 'Liabilities', Array.from({ length: 6 }, (_, index) => `Debt ${String(index + 1)}`));
  await addAccounts(page, 'Equity', Array.from({ length: 6 }, (_, index) => `Capital ${String(index + 1)}`));
  await showAt(page, WIDE);

  const { Assets, Equity } = await typeBoxes(page);
  expect(bottom(Equity), 'Liabilities and Equity are the taller column').toBeGreaterThan(bottom(Assets) + 100);
  await expectTwoColumns(page);
});

test('keeps an empty Account type, its Band and its add controls in its place, at 1280px', async ({ page }) => {
  test.slow();
  await signIn(page);
  await showSettings(page);
  await remove(page, 'Revenue', 'Salary');
  await remove(page, 'Liabilities', CARD);
  await showAt(page, WIDE);

  for (const type of ['Revenue', 'Liabilities'] as const) {
    const empty = accountType(page, type);
    await expect(empty).toBeVisible();
    await expect(empty.getByRole('button', { name: 'Add account', exact: true })).toBeVisible();
    await expect(empty.getByRole('button', { name: 'Add group', exact: true })).toBeVisible();
  }
  await expectTwoColumns(page);
});

const LONG_NAME = 'W'.repeat(40);

const LONG_DESCRIPTION = Array.from({ length: 28 }, () => 'lengthy').join(' ');

for (const { at, size } of EVERY_VIEWPORT) {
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

    for (const [type, name, groupName] of names) {
      const column = await boxOf(accountType(page, type), `the ${type} Account type`);
      for (const rowName of [name, groupName]) {
        for (const action of ['Edit', 'Delete']) {
          const control = await boxOf(
            row(accountType(page, type), rowName).getByRole('button', { name: action, exact: true }).first(),
            `${action} of ${rowName}`,
          );
          expect(control.x, `${action} of ${rowName} starts within ${type}`).toBeGreaterThanOrEqual(column.x - LEVEL);
          expect(control.x + control.width, `${action} of ${rowName} ends within ${type}`).toBeLessThanOrEqual(
            column.x + column.width + LEVEL,
          );
        }
      }
    }
    await expectNoOverflow(page, size);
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

test('reorders within an Account type by dragging at 1280px and keeps the order after a reload', async ({ page }) => {
  test.slow();
  await signIn(page);
  await addAccount(page, 'Liabilities', { name: 'Wallet' });
  await showAt(page, WIDE);
  const liabilities = accountType(page, 'Liabilities');
  await expectOrder(liabilities, [CARD, 'Wallet']);

  await dragTo(page, grip(liabilities, 'Wallet'), centre(await boxOf(grip(liabilities, CARD), 'the grip dropped onto')));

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

  await dragTo(page, grip(assets, 'Purse'), centre(await boxOf(grip(liabilities, CARD), 'a grip in Liabilities')));
  await expectAfterReload(page, [
    ['Assets', assetsOrder],
    ['Liabilities', [CARD]],
  ]);

  await dragTo(page, grip(liabilities, CARD), centre(await boxOf(grip(equity, 'Opening balance equity'), 'a grip in Equity')));
  await expectAfterReload(page, [
    ['Liabilities', [CARD]],
    ['Equity', ['Opening balance equity']],
  ]);

  const revenue = accountType(page, 'Revenue');
  const expenses = accountType(page, 'Expenses');
  await dragTo(page, grip(revenue, 'Salary'), centre(await boxOf(grip(expenses, 'Food'), 'a grip in Expenses')));
  await expectAfterReload(page, [['Revenue', ['Salary']]]);
});
