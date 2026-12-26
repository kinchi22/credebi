import { expect, test, type Locator, type Page } from '@playwright/test';
import { accountType, addAccount, bottom, boxOf, row, showSettings } from './accounts';
import { amountInput, arrangeEditEntry, arrangeNewEntry, arrangeTemplate, removeButton, type Arranged } from './amount-clear';
import { accountTick, lineGroup, openEntryForm, type Account, type Side } from './entries';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE, WIDE } from './viewport';

const VIEWPORTS = [
  { called: 'a phone width', viewport: PHONE },
  { called: 'a desktop width', viewport: WIDE },
] as const;

const SURFACES: readonly { name: string; arrange: (page: Page) => Promise<Arranged> }[] = [
  { name: 'the entry form', arrange: (page) => arrangeNewEntry(page, 'Multi-line mode') },
  { name: 'Edit entry', arrange: (page) => arrangeEditEntry(page, 'Multi-line mode') },
  { name: 'the frequent entry dialog', arrange: (page) => arrangeTemplate(page, 'Multi-line mode') },
];

const LINES: readonly { side: Side; account: Account }[] = [
  { side: 'Debit', account: 'Food' },
  { side: 'Credit', account: 'Cash' },
];

const RIGHT_AFTER_PX = 16;

async function expectRightAfterName(line: Locator): Promise<void> {
  const remove = await boxOf(removeButton(line), 'Remove');
  const direction = await boxOf(line.getByTestId('balance-direction'), 'the Balance direction');
  const input = await boxOf(amountInput(line), 'the amount field');
  const whole = await boxOf(line, 'the line');

  const gap = remove.x - (direction.x + direction.width);
  expect(gap, 'Remove stands after the Balance direction').toBeGreaterThanOrEqual(-1);
  expect(gap, 'Remove stands next to the Balance direction').toBeLessThanOrEqual(RIGHT_AFTER_PX);
  expect(remove.y, 'Remove is level with the Account name').toBeLessThan(bottom(direction));
  expect(bottom(remove), 'Remove is level with the Account name').toBeGreaterThan(direction.y);
  expect(remove.x + remove.width, "Remove is outside the amount's column").toBeLessThanOrEqual(input.x);
  expect(Math.abs(whole.x + whole.width - (input.x + input.width)), "the amount's column holds the field alone").toBeLessThanOrEqual(1);
}

for (const { name, arrange } of SURFACES) {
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

for (const { called, viewport, side } of [
  { called: 'a phone width', viewport: PHONE, side: 32 },
  { called: 'a desktop width', viewport: WIDE, side: 28 },
]) {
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
    const input = await boxOf(amountInput(line), 'the amount field');
    expect(remove.width).toBeCloseTo(side, 0);
    expect(remove.height).toBeCloseTo(side, 0);
    expect(remove.x, 'Remove stands after the name').toBeGreaterThanOrEqual(name.x + name.width - 1);
    expect(remove.x + remove.width, 'Remove clears the amount field').toBeLessThanOrEqual(input.x);
  });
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
