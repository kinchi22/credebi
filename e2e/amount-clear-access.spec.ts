import { expect, test, type Locator, type Page } from '@playwright/test';
import { addOldWallet, OLD_WALLET, WALLET_ENDED, WALLET_IN_USE, WALLET_STILL_IN_USE } from './accounts';
import { amountInput, clearButton, fillAmounts, lineField, removeButton, SURFACES } from './amount-clear';
import { openForm } from './amount-expressions';
import { amountField, JUNE, main, openPlan, signInForBudget } from './budget';
import { fillButton } from './difference-fill';
import { addLine, lineAmount, lineGroup, openMultiLineForm } from './entries';
import { chooseLanguageAtSettings, tabTo, type Language } from './language';
import { expectFormTakesInput } from './loading-indicator';
import { holdServerActions } from './routes';

const ENTRIES = '/entries';

const AMOUNTS = ['500', '1000', '1500'] as const;

for (const { name, arrange, mode } of SURFACES) {
  test(`takes Tab from an amount to what follows it, past Clear amount and Remove, in ${name}`, async ({ page }) => {
    const { scope, fields, save } = await arrange(page);
    await fillAmounts(fields, AMOUNTS);
    for (const { clear } of fields) await expect(clear).toBeVisible();
    const after = mode === 'Two-line mode' ? save : fillButton(scope);
    const stops: readonly Locator[] = [...fields.map(({ input }) => input), after];

    await stops[0]?.focus();
    for (const stop of stops.slice(1)) {
      await page.keyboard.press('Tab');
      await expect(stop).toBeFocused();
    }
  });

  test(`disables Clear amount${mode === 'Two-line mode' ? '' : ' and Remove'} while ${name} saves`, async ({ page }) => {
    const { scope, fields, save } = await arrange(page);
    await fillAmounts(fields, AMOUNTS);
    for (const { clear } of fields) await expect(clear).toBeEnabled();
    const saving = await holdServerActions(page, ENTRIES);

    await save.click();

    for (const { clear } of fields) await expect(clear).toBeDisabled();
    if (mode === 'Multi-line mode') {
      await expect(removeButton(lineGroup(scope, 'Debit', 'Food'))).toBeDisabled();
    }
    saving.release();
  });
}

const tabbedOnTheWay = async (page: Page, to: Locator, watched: Locator): Promise<boolean> => {
  let stopped = false;
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press('Tab');
    stopped ||= (await watched.and(page.locator(':focus')).count()) > 0;
    if ((await to.and(page.locator(':focus')).count()) > 0) break;
  }
  await expect(to).toBeFocused();
  return stopped;
};

test('takes Tab to Remove only on a line whose Account is not active on the day', async ({ page }) => {
  const form = await openMultiLineForm(page, addOldWallet);
  await form.getByLabel('Date').fill(WALLET_IN_USE);
  await addLine(form, { side: 'Debit', account: 'Food', amount: '500' });
  await addLine(form, { side: 'Debit', account: OLD_WALLET, amount: '500' });
  const food = lineAmount(form, 'Debit', 'Food');
  const wallet = amountInput(lineGroup(form, 'Debit', OLD_WALLET));
  const remove = removeButton(lineGroup(form, 'Debit', OLD_WALLET));

  await form.getByLabel('Date').fill(WALLET_ENDED);
  await food.focus();
  expect(await tabbedOnTheWay(page, wallet, remove), 'Tab reaches Remove of the line not active').toBe(true);

  await form.getByLabel('Date').fill(WALLET_STILL_IN_USE);
  await food.focus();
  await page.keyboard.press('Tab');
  await expect(wallet).toBeFocused();
});

test('reaches Remove by Tab on a line not active on the day and removes it with Enter', async ({ page }) => {
  const form = await openMultiLineForm(page, addOldWallet);
  await form.getByLabel('Date').fill(WALLET_IN_USE);
  await addLine(form, { side: 'Debit', account: OLD_WALLET, amount: '500' });
  await addLine(form, { side: 'Credit', account: 'Cash', amount: '500' });
  await expect(lineField(form, 'Credit', 'Cash').clear).toBeVisible();
  await form.getByLabel('Date').fill(WALLET_ENDED);

  await form.getByLabel('Date').focus();
  await tabTo(page, removeButton(lineGroup(form, 'Debit', OLD_WALLET)));
  await page.keyboard.press('Enter');

  await expect(lineGroup(form, 'Debit', OLD_WALLET)).toHaveCount(0);
});

const NAMES: readonly { language: Language; amount: string; clear: string; remove: string }[] = [
  { language: 'en', amount: 'Amount', clear: 'Clear amount', remove: 'Remove' },
  { language: 'ko', amount: '\uAE08\uC561', clear: '\uAE08\uC561 \uC9C0\uC6B0\uAE30', remove: '\uC0AD\uC81C' },
  { language: 'ja', amount: '\u91D1\u984D', clear: '\u91D1\u984D\u3092\u30AF\u30EA\u30A2', remove: '\u524A\u9664' },
];

for (const { language, amount, clear, remove } of NAMES) {
  test(`names the clear button and Remove apart in "${language}"`, async ({ page }) => {
    await openForm(page, 'Multi-line mode');
    if (language !== 'en') await chooseLanguageAtSettings(page, language);
    await page.goto(ENTRIES);
    const shown = page.getByRole('main');
    await expectFormTakesInput(shown);
    await shown.getByRole('checkbox', { name: 'Food', exact: true }).first().check();

    await shown.getByLabel(amount, { exact: true }).fill('12');

    await expect(clearButton(shown, clear)).toHaveCount(1);
    await expect(shown.getByRole('button', { name: remove, exact: true })).toHaveCount(1);
  });
}

test('has no Clear amount button in the Budget plan', async ({ page }) => {
  await signInForBudget(page);
  await openPlan(page, JUNE);

  await amountField(page, 'Food').fill('4000');

  await expect(amountField(page, 'Food')).toHaveValue('4000');
  await expect(clearButton(main(page))).toHaveCount(0);
});
