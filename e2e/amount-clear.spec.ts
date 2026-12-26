import { expect, test, type Locator } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import {
  arrangeNewEntry,
  clearButton,
  fillAmounts,
  lineField,
  MODES,
  soleField,
  SURFACES,
  STARTING_AMOUNTS,
  type AmountField,
} from './amount-clear';
import { amountAnnounced, openForm } from './amount-expressions';
import { fillButton } from './difference-fill';
import { fillFormFrom, saveTemplates, twoLineTemplate, uniqueTitle } from './entry-templates';
import {
  addLine,
  DAY,
  lineAmount,
  offeredTitle,
  openEntryForm,
  postEntries,
  tickEmpty,
  titled,
  titleField,
} from './entries';
import { signIn } from './session';

const HELD_TEXT = ['0', 'abc', '   '] as const;

const RETYPED = '700';

async function expectCleared({ input, clear }: AmountField): Promise<void> {
  await clear.click();

  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(clear).toBeHidden();
}

const valuesOf = (fields: readonly Locator[]): Promise<string[]> =>
  Promise.all(fields.map((field) => field.inputValue()));

for (const { name, arrange } of SURFACES) {
  test(`shows Clear amount while an amount field holds text, focused or not, in ${name}`, async ({ page }) => {
    const { fields } = await arrange(page);

    for (const { input, clear } of fields) {
      await input.fill('');
      await expect(input).toBeVisible();
      await expect(clear).toBeHidden();

      for (const held of ['12', ...HELD_TEXT]) {
        await input.fill(held);
        await expect(clear, `focused, holding "${held}"`).toBeVisible();
        await input.blur();
        await expect(input).toHaveValue(held);
        await expect(clear, `not focused, holding "${held}"`).toBeVisible();
      }

      await input.fill('');
      await expect(clear).toBeHidden();
    }
  });

  test(`empties and focuses that amount alone, keeps the rest and saves the amount typed next in ${name}`, async ({ page }) => {
    const { fields, heading, expectAccountsKept, save, expectSaved } = await arrange(page);
    const amounts = fields.length === 1 ? ['500'] : ['500', '1000', '1700'];
    await fillAmounts(fields, amounts);
    const [first, ...others] = fields;
    const kept = [...heading, ...others.map(({ input }) => input)];
    const before = await valuesOf(kept);

    await expectCleared(first);

    expect(await valuesOf(kept)).toEqual(before);
    await expectAccountsKept();

    await page.keyboard.type(RETYPED);
    await expect(first.input).toHaveValue(RETYPED);
    await save.click();

    await expectSaved([RETYPED, ...amounts.slice(1)]);
  });

  test(`leaves an expression not yet calculated empty without announcing an amount, and empties an announcement already made, in ${name}`, async ({ page }) => {
    const { fields, announcedIn } = await arrange(page);
    const [field] = fields;
    const announced = announcedIn.getByRole('status').filter({ hasText: amountAnnounced('1550') });

    for (const typed of ['1200+350', '1200+']) {
      await field.input.fill(typed);
      await expectCleared(field);
      await expect(announced).toHaveCount(0);
    }

    await field.input.fill('1200+350');
    await field.input.press('Enter');
    await expect(announced).toHaveCount(1);

    await expectCleared(field);

    await expect(announced).toHaveCount(0);
  });
}

for (const { name, arrange, mode } of SURFACES.filter((surface) => surface.name.startsWith('Edit entry'))) {
  test(`clears an amount filled from the Entry being edited in ${name}`, async ({ page }) => {
    const { fields } = await arrange(page);

    for (const [index, field] of fields.entries()) {
      await expect(field.input).toHaveValue(STARTING_AMOUNTS[mode][index] ?? '');
      await expect(field.clear).toBeVisible();
    }
    for (const field of fields) await expectCleared(field);
  });
}

test('clears an amount filled by Prefill', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [titled('Starbucks', 'Coffee', DAY)]);
  const form = await openEntryForm(page, 'Two-line mode');
  await titleField(form).fill('Star');
  await offeredTitle(page, 'Starbucks').click();
  const field = soleField(form);
  await expect(field.input).not.toHaveValue('');

  await expectCleared(field);
});

for (const mode of MODES) {
  test(`clears an amount filled by a frequent entry in ${mode}`, async ({ page }) => {
    const form = await openForm(page, mode);
    const title = uniqueTitle('Rent');
    await saveTemplates(page, mode, [twoLineTemplate(title, '', 'Food', 'Cash', '900')]);
    await fillFormFrom(page, title);
    const field = mode === 'Two-line mode' ? soleField(form) : lineField(form, 'Debit', 'Food');
    await expect(field.input).toHaveValue('900');

    await expectCleared(field);
  });
}

test('clears an amount filled by Fill difference', async ({ page }) => {
  const form = await openForm(page, 'Multi-line mode');
  await addLine(form, { side: 'Debit', account: 'Food', amount: '500' });
  await tickEmpty(form, 'Credit', 'Cash');
  await fillButton(form).click();
  await expect(lineAmount(form, 'Credit', 'Cash')).toHaveValue('500');

  await expectCleared(lineField(form, 'Credit', 'Cash'));
});

test('has no Clear amount button in an entry form with nothing typed', async ({ page }) => {
  const { scope, fields } = await arrangeNewEntry(page, 'Two-line mode');
  const [field] = fields;
  await expect(field.input).toBeVisible();
  await expect(clearButton(scope)).toBeHidden();

  await field.input.fill('1');

  await expect(clearButton(scope)).toBeVisible();
});
