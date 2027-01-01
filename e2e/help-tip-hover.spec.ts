import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addOldWallet,
  BOOKS_OPEN,
  boxOf,
  bottom,
  centre,
  dayInBrowser,
  openAdd,
  OLD_WALLET,
  type Point,
  right,
  showEndedAccounts,
  showSettings,
  WALLET_ENDED,
  WALLET_IN_USE,
} from './accounts';
import { budgetPath, signInForBudget } from './budget';
import { endedButton, periodPanel, rowName } from './ended-account-mark';
import { addLine, lineGroup, notActiveMark, openEntryForm } from './entries';
import {
  ACTIVE_PERIOD_EXPLANATION,
  arriveAtSettings,
  FIXED_EXPLANATION,
  helpTipButton,
  NOT_ACTIVE_ON_THIS_DAY,
  settingsLink,
} from './help-tip';
import { signIn } from './session';
import { expectWarning, spendIn, tipPanel, warningLine, warningTip } from './unbudgeted-months';
import { CHECKBOX_NAME } from './variability';
import { PHONE, waitFrames, WIDE } from './viewport';

const ALTERNATE_MONTHS = ['2025', '2026'].flatMap((year) =>
  ['01', '03', '05', '07', '09', '11'].map((month) => `${year}-${month}`),
);

const ALTERNATE_LINE = 'Jan 2025, Mar 2025, May 2025 and 9 more months';

const GUTTER = 24;

const INTO_PANEL: Point = { x: 8, y: 12 };

const INTO_FITTED_PANEL = 6;

const INSIDE_END = 2;

const BELOW_MESSAGE = 20;

const OUTSIDE: Point = { x: 1, y: 1 };

async function moveStraightTo(page: Page, { x, y }: Point): Promise<void> {
  await page.mouse.move(x, y, { steps: 60 });
  await waitFrames(page, 3);
}

async function hoverOpen(button: Locator, panel: Locator): Promise<void> {
  await button.hover();
  await expect(panel).toBeVisible();
}

async function expectStaysOpen(button: Locator, panel: Locator): Promise<void> {
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
}

async function expectClosed(button: Locator, panel: Locator): Promise<void> {
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
}

const panelWith = (scope: Locator, explanation: string): Locator =>
  scope.getByRole('status').filter({ hasText: explanation }).locator(':scope > *');

const scrollTopOf = (list: Locator): Promise<number> =>
  list.evaluate((element: { readonly scrollTop: number }) => element.scrollTop);

async function alternateMonthsWarning(page: Page): Promise<{ button: Locator; panel: Locator }> {
  await signInForBudget(page);
  await spendIn(page, ALTERNATE_MONTHS);
  await page.goto(budgetPath('2025-01', '2026-12'));
  await expectWarning(page, ALTERNATE_LINE);
  return { button: warningTip(page, ALTERNATE_LINE), panel: tipPanel(page) };
}

async function markedWalletLine(page: Page): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await addOldWallet(page);
  const form = await openEntryForm(page, 'Multi-line mode');
  await form.getByLabel('Date').fill(WALLET_IN_USE);
  await addLine(form, { side: 'Debit', account: OLD_WALLET, amount: '500' });
  await form.getByLabel('Date').fill(WALLET_ENDED);
  const line = lineGroup(form, 'Debit', OLD_WALLET);
  await expect(notActiveMark(line)).toBeVisible();
  return line;
}

test('lets the pointer go straight from the button of a long message to its panel, and scroll the list it holds', async ({ page }) => {
  test.slow();
  const { button, panel } = await alternateMonthsWarning(page);

  await hoverOpen(button, panel);
  const buttonBox = await boxOf(button, 'the button');
  const shown = await boxOf(panel, 'the panel');
  expect(buttonBox.x - (await boxOf(warningLine(page), 'the message')).x).toBeGreaterThan(shown.width);
  const list = panel.getByRole('list');
  const listBox = await boxOf(list, 'the list');
  await moveStraightTo(page, { x: shown.x + GUTTER, y: centre(listBox).y });

  await expectStaysOpen(button, panel);
  expect(await scrollTopOf(list)).toBe(0);
  await page.mouse.wheel(0, 500);
  await expect.poll(() => scrollTopOf(list)).toBeGreaterThan(0);
  expect(right(shown), 'the panel ends where the button does').toBeCloseTo(right(buttonBox), 0);
  expect(shown.x).toBeGreaterThanOrEqual(GUTTER);

  await moveStraightTo(page, OUTSIDE);
  await expectClosed(button, panel);
});

test('lets the pointer go on a slanted path from the button of a short message to a link at the left of its panel', async ({ page }) => {
  const line = await markedWalletLine(page);
  const button = helpTipButton(line, NOT_ACTIVE_ON_THIS_DAY);
  const panel = panelWith(line, ACTIVE_PERIOD_EXPLANATION);

  await hoverOpen(button, panel);
  const shown = await boxOf(panel, 'the panel');
  const message = await boxOf(notActiveMark(line), 'the message');
  expect(shown.x, 'the panel starts where the row does').toBeCloseTo(message.x, 0);
  await moveStraightTo(page, { x: shown.x + INTO_PANEL.x, y: shown.y + INTO_PANEL.y });

  await expectStaysOpen(button, panel);
  await settingsLink(panel).click();
  await arriveAtSettings(page);
});

test('stays open over the message and the panel, closes outside both, and does not open on the message alone', async ({ page }) => {
  const line = await markedWalletLine(page);
  const button = helpTipButton(line, NOT_ACTIVE_ON_THIS_DAY);
  const panel = panelWith(line, ACTIVE_PERIOD_EXPLANATION);
  const message = notActiveMark(line);

  await message.hover();
  await waitFrames(page, 3);
  await expectClosed(button, panel);

  await hoverOpen(button, panel);
  await moveStraightTo(page, centre(await boxOf(message, 'the message')));
  await expectStaysOpen(button, panel);
  await moveStraightTo(page, centre(await boxOf(panel, 'the panel')));
  await expectStaysOpen(button, panel);
  await moveStraightTo(page, centre(await boxOf(message, 'the message')));
  await expectStaysOpen(button, panel);
  await moveStraightTo(page, OUTSIDE);
  await expectClosed(button, panel);
});

test('leaves no gap between a wrapped message and its panel, and keeps the panel within the screen', async ({ page }) => {
  test.slow();
  await page.setViewportSize(PHONE);
  const { button, panel } = await alternateMonthsWarning(page);

  await hoverOpen(button, panel);
  const buttonBox = await boxOf(button, 'the button');
  const message = await boxOf(warningLine(page), 'the message');
  expect(message.height, 'the message wraps').toBeGreaterThan(buttonBox.height);
  const shown = await boxOf(panel, 'the panel');
  expect(shown.x, 'the panel starts no further left than the row').toBeGreaterThanOrEqual(message.x);
  expect(right(buttonBox) - message.x, 'the button ends past a panel at the start of the row').toBeGreaterThan(shown.width);
  await moveStraightTo(page, {
    x: Math.min(centre(buttonBox).x, right(shown) - INSIDE_END),
    y: bottom(message) + BELOW_MESSAGE,
  });

  await expectStaysOpen(button, panel);
  expect(right(shown), 'the panel ends where the button does, or at the screen gutter').toBeCloseTo(
    Math.min(right(buttonBox), PHONE.width - GUTTER),
    0,
  );
});

test('lets the pointer reach the panel of a Help tip in a dialog, and keeps the panel inside the dialog', async ({ page }) => {
  await signIn(page);
  await showSettings(page);
  const dialog = await openAdd(page, 'Expenses', 'account');
  const button = helpTipButton(dialog, CHECKBOX_NAME.en.Expenses);
  const panel = panelWith(dialog, FIXED_EXPLANATION);

  for (const size of [WIDE, PHONE]) {
    await page.setViewportSize(size);
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await expectClosed(button, panel);
    await hoverOpen(button, panel);
    const shown = await boxOf(panel, 'the panel');
    const around = await boxOf(dialog, 'the dialog');
    expect(shown.x).toBeGreaterThanOrEqual(around.x);
    expect(right(shown)).toBeLessThanOrEqual(right(around));
    expect(right(shown)).toBeLessThanOrEqual(size.width - GUTTER);
    await moveStraightTo(page, { x: shown.x + INTO_PANEL.x, y: shown.y + INTO_PANEL.y });
    await expectStaysOpen(button, panel);
  }
});

async function endedAccountTip(page: Page, name: string): Promise<{ button: Locator; panel: Locator; text: Locator }> {
  await signIn(page);
  const start = await dayInBrowser(page, -30);
  const end = await dayInBrowser(page, -1);
  await addAccount(page, 'Assets', { name, activeFrom: start, activeUntil: end });
  await showSettings(page);
  await showEndedAccounts(page).check();
  const assets = accountType(page, 'Assets');
  return {
    button: endedButton(assets, name),
    panel: periodPanel(page, name, start, end),
    text: rowName(assets, name),
  };
}

test('opens nothing on the name of an ended Account, and lets the pointer go on a slanted path from its button to its panel', async ({ page }) => {
  const { button, panel, text } = await endedAccountTip(page, 'Old wallet');

  await text.hover();
  await waitFrames(page, 3);
  await expectClosed(button, panel);

  await hoverOpen(button, panel);
  const shown = await boxOf(panel, 'the panel');
  expect(shown.x, 'the panel starts where the row does').toBeCloseTo((await boxOf(text, 'the name')).x, 0);
  await moveStraightTo(page, { x: shown.x + INTO_FITTED_PANEL, y: centre(shown).y });

  await expectStaysOpen(button, panel);
  await moveStraightTo(page, OUTSIDE);
  await expectClosed(button, panel);
});

test('ends the panel of an ended Account with a long name where its button ends, within reach of the pointer', async ({ page }) => {
  const { button, panel, text } = await endedAccountTip(page, 'Old travel money wallet kept at home');

  await hoverOpen(button, panel);
  const shown = await boxOf(panel, 'the panel');
  const buttonBox = await boxOf(button, 'the button');
  expect(right(buttonBox) - (await boxOf(text, 'the name')).x).toBeGreaterThan(shown.width);
  await moveStraightTo(page, { x: shown.x + INTO_FITTED_PANEL, y: centre(shown).y });

  await expectStaysOpen(button, panel);
  expect(right(shown), 'the panel ends where the button does').toBeCloseTo(right(buttonBox), 0);
});
