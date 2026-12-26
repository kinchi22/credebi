import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  arrangeEditEntry,
  arrangeNewEntry,
  arrangeTemplate,
  fillAmounts,
  MODES,
  type Arranged,
} from './amount-clear';
import { closeDialog, keepEditing } from './dialog';
import { fillButton } from './difference-fill';
import { amountShown, entries, listedEntry } from './entries';

const BALANCED = ['500', '1000', '1500'] as const;

const FILLABLE_SURFACES: readonly { name: string; arrange: (page: Page) => Promise<Arranged> }[] = [
  { name: 'the entry form', arrange: (page) => arrangeNewEntry(page, 'Multi-line mode') },
  { name: 'Edit entry', arrange: (page) => arrangeEditEntry(page, 'Multi-line mode') },
  { name: 'the frequent entry dialog', arrange: (page) => arrangeTemplate(page, 'Multi-line mode') },
];

async function expectTotals(scope: Locator, debit: string, credit: string, difference: string): Promise<void> {
  await expect(scope.getByTestId('debit-total')).toHaveText(amountShown(debit));
  await expect(scope.getByTestId('credit-total')).toHaveText(amountShown(credit));
  await expect(scope.getByTestId('difference')).toHaveText(amountShown(difference));
}

for (const { name, arrange } of FILLABLE_SURFACES) {
  test(`follows a cleared amount in the Side's total and the Difference, and lets Fill difference fill it, in ${name}`, async ({ page }) => {
    const { scope, fields } = await arrange(page);
    await fillAmounts(fields, BALANCED);
    await expectTotals(scope, '1,500', '1,500', '0');
    const cleared = fields[1];
    if (cleared === undefined) throw new Error('the Entry has a second line');

    await cleared.clear.click();

    await expectTotals(scope, '500', '1,500', '-1,000');
    await fillButton(scope).click();
    await expect(cleared.input).toHaveValue('1000');
    await expectTotals(scope, '1,500', '1,500', '0');
  });
}

async function clearWhatNoFillCompletes({ fields }: Arranged): Promise<void> {
  for (const { clear } of fields.slice(0, 2)) await clear.click();
}

for (const mode of MODES) {
  test(`posts nothing from the entry form while a cleared amount is left blank in ${mode}`, async ({ page }) => {
    const arranged = await arrangeNewEntry(page, mode);
    const { fields, save, memo } = arranged;
    await fillAmounts(fields, BALANCED);
    await clearWhatNoFillCompletes(arranged);

    await save.click();

    await expect(fields[0].input).toBeFocused();
    await expect(fields[0].input).toHaveValue('');
    await page.reload();
    await expect(entries(page)).toBeVisible();
    await expect(listedEntry(page, memo)).toHaveCount(0);
  });

  test(`saves nothing from Edit entry while a cleared amount is left blank in ${mode}`, async ({ page }) => {
    const arranged = await arrangeEditEntry(page, mode);
    const { scope, fields, save, memo } = arranged;
    await clearWhatNoFillCompletes(arranged);

    await save.click();

    await expect(fields[0].input).toBeFocused();
    await expect(scope).toBeVisible();
    await page.reload();
    await expect(listedEntry(page, memo)).toContainText(amountShown(mode === 'Two-line mode' ? '500' : '1,000'));
  });

  test(`saves a cleared amount as blank from the frequent entry dialog in ${mode}`, async ({ page }) => {
    const { fields, save, expectSaved } = await arrangeTemplate(page, mode);
    await fillAmounts(fields, BALANCED);
    const [first] = fields;

    await first.clear.click();
    await save.click();

    await expectSaved(['', ...BALANCED.slice(1)]);
  });

  test(`asks before discarding a saved amount cleared in Edit entry in ${mode}`, async ({ page }) => {
    const { scope, fields } = await arrangeEditEntry(page, mode);
    const [first] = fields;

    await first.clear.click();
    await closeDialog(scope);

    await keepEditing(scope, first.input, '');
  });
}
