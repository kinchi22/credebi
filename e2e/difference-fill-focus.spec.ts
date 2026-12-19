import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { fillButton, LARGEST_AMOUNT } from './difference-fill';
import {
  accountTick,
  addLine,
  amountShown,
  lineAmount,
  openAccountSheet,
  openEntryForm,
  openMultiLineForm,
  pressDone,
} from './entries';
import { signIn } from './session';
import { PHONE, scrollY, waitFrames } from './viewport';

const MOST_TABS = 40;

const PHONE_480 = { width: PHONE.width, height: 480 } as const;

const difference = (form: Locator): Locator => form.getByTestId('difference');

const emptyCredit = (form: Locator): Locator => lineAmount(form, 'Credit', 'Cash');

async function setUpOneEmptyCredit(page: Page): Promise<Locator> {
  const form = await openMultiLineForm(page);
  await addLine(form, { side: 'Debit', account: 'Food', amount: '500' });
  await addLine(form, { side: 'Debit', account: 'Transportation', amount: '1000' });
  await accountTick(form, 'Credit', 'Cash').check();
  await expect(emptyCredit(form)).toHaveValue('');
  await expect(difference(form)).toHaveText(amountShown('1,500'));
  return form;
}

async function tabTowardFillButton(page: Page, form: Locator): Promise<void> {
  await form.getByLabel('Date').click();
  for (let presses = 0; presses < MOST_TABS; presses += 1) {
    await page.keyboard.press('Tab');
    if ((await fillButton(form).and(page.locator(':focus')).count()) === 1) return;
  }
}

async function expectFilledAndUnavailable(form: Locator): Promise<void> {
  await expect(emptyCredit(form)).toHaveValue('1500');
  await expect(difference(form)).toHaveText(amountShown('0'));
  await expect(fillButton(form)).toBeDisabled();
}

for (const key of ['Enter', 'Space'] as const) {
  test(`keeps focus on the button after ${key} fills the Difference and makes the button unavailable`, async ({ page }) => {
    const form = await setUpOneEmptyCredit(page);
    await tabTowardFillButton(page, form);
    await expect(fillButton(form)).toBeFocused();
    await expect(fillButton(form)).not.toHaveCSS('outline-style', 'none');

    await page.keyboard.press(key);

    await expectFilledAndUnavailable(form);
    await expect(fillButton(form)).toBeFocused();
    await expect(fillButton(form)).not.toHaveCSS('outline-style', 'none');
    await expect(emptyCredit(form)).not.toBeFocused();
  });
}

test('keeps the unavailable button focusable and focused when it is activated from the keyboard', async ({ page }) => {
  const form = await openMultiLineForm(page);
  await addLine(form, { side: 'Debit', account: 'Food', amount: LARGEST_AMOUNT });
  await addLine(form, { side: 'Debit', account: 'Transportation', amount: '1' });
  await accountTick(form, 'Credit', 'Cash').check();
  await expect(fillButton(form)).toBeDisabled();

  await tabTowardFillButton(page, form);
  await expect(fillButton(form)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');

  await expect(fillButton(form)).toBeFocused();
  await expect(emptyCredit(form)).toHaveValue('');
});

test('focuses the filled amount and lets it be replaced when it is clicked after a fill', async ({ page }) => {
  const form = await setUpOneEmptyCredit(page);
  await fillButton(form).click();
  await expectFilledAndUnavailable(form);

  await emptyCredit(form).click();
  await expect(emptyCredit(form)).toBeFocused();
  await emptyCredit(form).press('ControlOrMeta+a');
  await emptyCredit(form).pressSequentially('1200');

  await expect(emptyCredit(form)).toHaveValue('1200');
  await expect(difference(form)).toHaveText(amountShown('300'));
});

test.describe('on a touch phone', () => {
  test.use({ viewport: PHONE_480, hasTouch: true });

  test('fills the amount on a tap without focusing it or scrolling the page', { tag: '@webkit' }, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const form = await openEntryForm(page, 'Multi-line mode');
    const debitAccounts = ['Food', 'Transportation', 'Other living expenses'] as const;
    const creditAccounts = ['Cash', 'Bank deposits', 'Credit card payable', 'Opening balance equity', 'Salary'] as const;
    const debitSheet = await openAccountSheet(form, 'Debit');
    for (const account of debitAccounts) {
      await accountTick(debitSheet, 'Debit', account).check();
    }
    await pressDone(debitSheet);
    const creditSheet = await openAccountSheet(form, 'Credit');
    for (const account of creditAccounts) {
      await accountTick(creditSheet, 'Credit', account).check();
    }
    await pressDone(creditSheet);
    for (const account of debitAccounts.slice(1)) {
      await lineAmount(form, 'Debit', account).fill('100');
    }
    for (const account of creditAccounts) {
      await lineAmount(form, 'Credit', account).fill('100');
    }
    const filled = lineAmount(form, 'Debit', 'Food');
    await expect(filled).toHaveValue('');
    await expect(difference(form)).toHaveText(amountShown('-300'));

    await fillButton(form).scrollIntoViewIfNeeded();
    await waitFrames(page, 3);
    const filledBox = await filled.boundingBox();
    expect((filledBox?.y ?? Number.NaN) + (filledBox?.height ?? Number.NaN), 'the amount to fill is above the viewport').toBeLessThan(0);
    await expect(fillButton(form)).toBeInViewport();
    const before = await scrollY(page);

    await fillButton(form).tap();

    await expect(filled).toHaveValue('300');
    await expect(difference(form)).toHaveText(amountShown('0'));
    await expect(filled).not.toBeFocused();
    await waitFrames(page, 3);
    expect(await scrollY(page)).toBe(before);
  });
});
