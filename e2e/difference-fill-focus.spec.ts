import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountTick,
  addLine,
  addLineOnPhone,
  amountShown,
  lineAmount,
  openAccountSheet,
  openMultiLineForm,
  pressDone,
} from './entries';
import { CATALOGUE } from './language';
import { PHONE, scrollY, waitFrames } from './viewport';

const FILL_DIFFERENCE = CATALOGUE.en.multiLineForm.fillDifference;

const LARGEST_AMOUNT = String(Number.MAX_SAFE_INTEGER);

const MOST_TABS = 80;

const fillButton = (form: Locator): Locator => form.getByRole('button', { name: FILL_DIFFERENCE, exact: true });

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

async function tabToFillButton(page: Page, form: Locator): Promise<void> {
  await form.getByLabel('Date').click();
  for (let presses = 0; presses < MOST_TABS; presses += 1) {
    await page.keyboard.press('Tab');
    if ((await fillButton(form).evaluate('(button) => button === document.activeElement')) === true) return;
  }
  throw new Error('Tab never reached the Fill difference button');
}

async function expectFilledAndUnavailable(form: Locator): Promise<void> {
  await expect(emptyCredit(form)).toHaveValue('1500');
  await expect(difference(form)).toHaveText(amountShown('0'));
  await expect(fillButton(form)).toBeDisabled();
}

for (const key of ['Enter', 'Space'] as const) {
  test(`keeps focus on the button after ${key} fills the Difference and makes the button unavailable`, async ({ page }) => {
    const form = await setUpOneEmptyCredit(page);
    await tabToFillButton(page, form);
    await expect(fillButton(form)).not.toHaveCSS('outline-style', 'none');

    await page.keyboard.press(key);

    await expectFilledAndUnavailable(form);
    await expect(emptyCredit(form)).not.toBeFocused();
    await expect(fillButton(form)).toBeFocused();
    await expect(fillButton(form)).not.toHaveCSS('outline-style', 'none');
  });
}

test('changes nothing when the unavailable button is activated from the keyboard', async ({ page }) => {
  const form = await openMultiLineForm(page);
  await addLine(form, { side: 'Debit', account: 'Food', amount: LARGEST_AMOUNT });
  await addLine(form, { side: 'Debit', account: 'Transportation', amount: '1' });
  await accountTick(form, 'Credit', 'Cash').check();
  await expect(fillButton(form)).toBeDisabled();
  await tabToFillButton(page, form);

  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');

  await expect(emptyCredit(form)).toHaveValue('');
  await expect(fillButton(form)).toBeFocused();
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
  test.use({ viewport: PHONE, hasTouch: true });

  test('fills the amount on a tap without focusing it or scrolling the page', { tag: '@webkit' }, async ({ page }) => {
    const form = await openMultiLineForm(page);
    const debitSheet = await openAccountSheet(form, 'Debit');
    for (const account of ['Food', 'Transportation', 'Other living expenses'] as const) {
      await accountTick(debitSheet, 'Debit', account).check();
    }
    await pressDone(debitSheet);
    await lineAmount(form, 'Debit', 'Transportation').fill('100');
    await lineAmount(form, 'Debit', 'Other living expenses').fill('100');
    for (const account of ['Cash', 'Bank deposits', 'Credit card payable', 'Opening balance equity'] as const) {
      await addLineOnPhone(form, { side: 'Credit', account, amount: '100' });
    }
    const filled = lineAmount(form, 'Debit', 'Food');
    await expect(filled).toHaveValue('');
    await expect(difference(form)).toHaveText(amountShown('200'));

    await fillButton(form).evaluate("(button) => button.scrollIntoView({ block: 'end' })");
    await waitFrames(page, 3);
    const filledBox = await filled.boundingBox();
    expect((filledBox?.y ?? Number.NaN) + (filledBox?.height ?? Number.NaN), 'the amount to fill is above the viewport').toBeLessThan(0);
    await expect(fillButton(form)).toBeInViewport();
    const before = await scrollY(page);

    await fillButton(form).tap();

    await expect(filled).toHaveValue('200');
    await expect(difference(form)).toHaveText(amountShown('0'));
    await expect(filled).not.toBeFocused();
    await waitFrames(page, 3);
    expect(await scrollY(page)).toBe(before);
  });
});
