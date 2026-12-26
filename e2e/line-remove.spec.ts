import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  bottom,
  boxOf,
  centre,
  OLD_WALLET,
  row,
  showSettings,
  WALLET_ACTIVE_FROM,
  WALLET_ACTIVE_UNTIL,
  WALLET_ENDED,
  WALLET_IN_USE,
} from './accounts';
import { MULTI_LINE_SURFACES, removeButton, VIEWPORTS } from './amount-clear';
import { onlyAmount } from './amount-expressions';
import {
  accountTick,
  addLine,
  lineGroup,
  notActiveMark,
  openEntryForm,
  openMultiLineForm,
  type Account,
  type Side,
} from './entries';
import { BOOKS_OPEN, signIn } from './session';

const LINES: readonly { side: Side; account: Account }[] = [
  { side: 'Debit', account: 'Food' },
  { side: 'Credit', account: 'Cash' },
];

const RIGHT_AFTER_PX = 16;

async function expectRightAfterName(line: Locator): Promise<void> {
  const remove = await boxOf(removeButton(line), 'Remove');
  const direction = await boxOf(line.getByTestId('balance-direction'), 'the Balance direction');
  const input = await boxOf(onlyAmount(line), 'the amount field');
  const whole = await boxOf(line, 'the line');

  const gap = remove.x - (direction.x + direction.width);
  expect(gap, 'Remove stands after the Balance direction').toBeGreaterThanOrEqual(-1);
  expect(gap, 'Remove stands next to the Balance direction').toBeLessThanOrEqual(RIGHT_AFTER_PX);
  expect(remove.y, 'Remove is level with the Account name').toBeLessThan(bottom(direction));
  expect(bottom(remove), 'Remove is level with the Account name').toBeGreaterThan(direction.y);
  expect(remove.x + remove.width, "Remove is outside the amount's column").toBeLessThanOrEqual(input.x);
  expect(Math.abs(whole.x + whole.width - (input.x + input.width)), "the amount's column holds the field alone").toBeLessThanOrEqual(1);
}

for (const { name, arrange } of MULTI_LINE_SURFACES) {
  for (const { called, viewport } of VIEWPORTS) {
    test(`stands Remove right after the Account name and Balance direction at ${called} in ${name}`, async ({ page }) => {
      const { scope } = await arrange(page);
      await page.setViewportSize(viewport);

      for (const { side, account } of LINES) {
        await expectRightAfterName(lineGroup(scope, side, account));
      }
    });
  }

  test(`removes a line at once with no question from beside its Account name in ${name}`, async ({ page }) => {
    const { scope } = await arrange(page);
    const line = lineGroup(scope, 'Debit', 'Food');
    await expectRightAfterName(line);
    const dialogs = await page.getByRole('dialog').count();

    await removeButton(line).click();

    await expect(line).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(dialogs);
    await expect(accountTick(scope, 'Debit', 'Food')).not.toBeChecked();
    await expect(lineGroup(scope, 'Credit', 'Cash')).toBeVisible();
  });
}

const LONG_NAME = 'W'.repeat(40);

for (const { called, viewport, removeSide } of VIEWPORTS) {
  test(`wraps a long Account name and leaves Remove whole at ${called}`, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await addAccount(page, 'Expenses', { name: LONG_NAME, activeFrom: BOOKS_OPEN });
    const form = await openEntryForm(page, 'Multi-line mode');
    await accountTick(form, 'Debit', { added: LONG_NAME }).check();
    await accountTick(form, 'Debit', 'Food').check();
    await page.setViewportSize(viewport);
    const line = lineGroup(form, 'Debit', { added: LONG_NAME });
    const short = lineGroup(form, 'Debit', 'Food').getByText('Food', { exact: true });

    const name = await boxOf(line.getByText(LONG_NAME, { exact: true }), 'the long name');
    expect(name.height, 'the long name wraps').toBeGreaterThan((await boxOf(short, 'a short name')).height * 1.5);
    const remove = await boxOf(removeButton(line), 'Remove');
    const input = await boxOf(onlyAmount(line), 'the amount field');
    expect(remove.width).toBeCloseTo(removeSide, 0);
    expect(remove.height).toBeCloseTo(removeSide, 0);
    expect(remove.x, 'Remove stands after the name').toBeGreaterThanOrEqual(name.x + name.width - 1);
    expect(remove.x + remove.width, 'Remove clears the amount field').toBeLessThanOrEqual(input.x);
  });
}

async function pressBottomEdge(page: Page, button: Locator): Promise<void> {
  await button.scrollIntoViewIfNeeded();
  const box = await boxOf(button, 'Remove');
  await page.mouse.click(centre(box).x, bottom(box) - 1);
}

const ENDING_ACCOUNTS = [
  { called: 'a short Account name', name: OLD_WALLET.added, wraps: false },
  { called: 'an Account name that wraps', name: LONG_NAME, wraps: true },
] as const;

for (const { called: named, name, wraps } of ENDING_ACCOUNTS) {
  for (const { called, viewport } of VIEWPORTS) {
    test(`removes a line not active on the day by a press at the bottom edge of Remove, with ${named}, at ${called}`, async ({ page }) => {
      const form = await openMultiLineForm(page, (signedIn) =>
        addAccount(signedIn, 'Assets', { name, activeFrom: WALLET_ACTIVE_FROM, activeUntil: WALLET_ACTIVE_UNTIL }),
      );
      await form.getByLabel('Date').fill(WALLET_IN_USE);
      await addLine(form, { side: 'Debit', account: 'Food', amount: '500' });
      await addLine(form, { side: 'Debit', account: { added: name }, amount: '500' });
      await form.getByLabel('Date').fill(WALLET_ENDED);
      await page.setViewportSize(viewport);
      const line = lineGroup(form, 'Debit', { added: name });

      await expect(notActiveMark(line)).toBeVisible();
      if (wraps) {
        const short = lineGroup(form, 'Debit', 'Food').getByText('Food', { exact: true });
        const shown = await boxOf(line.getByText(name, { exact: true }), 'the long name');
        expect(shown.height, 'the long name wraps').toBeGreaterThan((await boxOf(short, 'a short name')).height * 1.5);
      }
      await pressBottomEdge(page, removeButton(line));

      await expect(line).toHaveCount(0);
    });
  }
}

const iconOf = (button: Locator): Promise<string> => button.locator('svg').innerHTML();

test("draws Remove as the trash icon of the Accounts section's Delete", async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await showSettings(page);
  const trash = await iconOf(
    row(accountType(page, 'Assets'), 'Cash').getByRole('button', { name: 'Delete', exact: true }).first(),
  );
  const form = await openEntryForm(page, 'Multi-line mode');
  await accountTick(form, 'Debit', 'Food').check();

  expect(await iconOf(removeButton(lineGroup(form, 'Debit', 'Food')))).toBe(trash);
});
