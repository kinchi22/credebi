import { expect, test, type Locator } from '@playwright/test';
import {
  accountChoice,
  accountTick,
  expectSheetOnSide,
  findAnAccount,
  lineAmount,
  listedEntry,
  memoOf,
  submit,
} from './entries';
import { openBooksForReset, pressReset } from './entry-form-reset';
import { memoField } from './entry-templates';
import { type EntryFormMode } from './settings';
import { MODES } from './sheet-tab-places';
import { selectTab } from './tabs';
import { WIDE_BELOW_SPLIT } from './viewport';

async function chooseOnBothSides(form: Locator, mode: EntryFormMode): Promise<void> {
  if (mode === 'Two-line mode') {
    await accountChoice(form, 'Debit', 'Food').check();
    await accountChoice(form, 'Credit', 'Cash').check();
    await form.getByLabel('Amount').fill('500');
    return;
  }
  await accountTick(form, 'Debit', 'Food').check();
  await selectTab(form, 'Credit');
  await accountTick(form, 'Credit', 'Cash').check();
  await lineAmount(form, 'Debit', 'Food').fill('500');
  await lineAmount(form, 'Credit', 'Cash').fill('500');
}

async function searchOnCredit(form: Locator): Promise<void> {
  await selectTab(form, 'Credit');
  await findAnAccount(form).fill('Sal');
  await expectSheetOnSide(form, 'Credit');
}

async function expectPickerStartedAfresh(form: Locator): Promise<void> {
  await expect(findAnAccount(form)).toHaveValue('');
  await expectSheetOnSide(form, 'Debit');
}

for (const mode of MODES) {
  test(`shows in the Account picker after a reset what it shows after Add entry, its search cleared and on the Debit side, in ${mode}`, async ({ page }) => {
    await page.setViewportSize(WIDE_BELOW_SPLIT);
    const form = await openBooksForReset(page, mode);
    const memo = memoOf('Added');
    await memoField(form).fill(memo);
    await chooseOnBothSides(form, mode);
    await searchOnCredit(form);
    await submit(form);
    await expect(listedEntry(page, memo)).toHaveCount(1);
    await expectPickerStartedAfresh(form);

    await memoField(form).fill('Discarded memo');
    await searchOnCredit(form);
    await pressReset(form);

    await expectPickerStartedAfresh(form);
  });
}
