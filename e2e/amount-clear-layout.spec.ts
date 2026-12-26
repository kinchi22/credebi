import { expect, test, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import {
  arrangeNewEntry,
  fillAmounts,
  removeButton,
  STARTING_AMOUNTS,
  VIEWPORTS,
  type AmountField,
} from './amount-clear';
import { lineGroup } from './entries';
import { MODES } from './sheet-tab-places';

const AMOUNTS = STARTING_AMOUNTS['Multi-line mode'];

type Inset = { readonly paddingRight: string; readonly borderRightWidth: string };

type Styled = {
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Styled) => Inset } | null;
  };
};

async function insetOf(element: Locator): Promise<number> {
  const { paddingRight, borderRightWidth } = await element.evaluate((each: Styled) => {
    const style = each.ownerDocument.defaultView?.getComputedStyle(each);
    return { paddingRight: style?.paddingRight ?? '', borderRightWidth: style?.borderRightWidth ?? '' };
  });
  const inset = parseFloat(paddingRight) + parseFloat(borderRightWidth);
  expect(Number.isFinite(inset), `an inset of ${paddingRight} and ${borderRightWidth}`).toBe(true);
  return inset;
}

async function contentEndOf(element: Locator): Promise<number> {
  const box = await boxOf(element, 'an amount');
  return box.x + box.width - (await insetOf(element));
}

async function placeOfDigits(form: Locator, input: Locator): Promise<readonly number[]> {
  const within = await boxOf(form, 'the form');
  const box = await boxOf(input, 'the amount field');
  return [box.x - within.x, box.y - within.y, box.width, box.height, await insetOf(input)].map(Math.round);
}

async function expectInsideField({ input, clear }: AmountField, width: number): Promise<void> {
  const field = await boxOf(input, 'the amount field');
  const button = await boxOf(clear, 'Clear amount');
  expect(button.width).toBeCloseTo(width, 0);
  expect(button.height).toBeCloseTo(field.height, 0);
  expect(button.y).toBeCloseTo(field.y, 0);
  expect(button.x + button.width, 'at the right end, inside the field').toBeLessThanOrEqual(field.x + field.width + 0.5);
  expect(field.x + field.width - (button.x + button.width), 'at the right end').toBeLessThanOrEqual(2);
  expect(button.x, 'clear of the digits').toBeGreaterThanOrEqual((await contentEndOf(input)) - 0.5);
}

for (const mode of MODES) {
  for (const { called, viewport, clearWidth, removeSide } of VIEWPORTS) {
    test(`does not move the digits when Clear amount appears or goes at ${called} in ${mode}`, async ({ page }) => {
      const { scope, fields } = await arrangeNewEntry(page, mode);
      await page.setViewportSize(viewport);

      for (const { input, clear } of fields) {
        const empty = await placeOfDigits(scope, input);
        await input.fill('1200');
        await expect(clear).toBeVisible();
        expect(await placeOfDigits(scope, input)).toEqual(empty);
        await clear.click();
        await expect(clear).toBeHidden();
        expect(await placeOfDigits(scope, input)).toEqual(empty);
      }
    });

    test(`gives Clear amount and Remove their sizes and places at ${called} in ${mode}`, async ({ page }) => {
      const { scope, fields } = await arrangeNewEntry(page, mode);
      await fillAmounts(fields, AMOUNTS);
      await page.setViewportSize(viewport);

      for (const field of fields) await expectInsideField(field, clearWidth);
      if (mode === 'Two-line mode') return;
      const remove = await boxOf(removeButton(lineGroup(scope, 'Debit', 'Food')), 'Remove');
      expect(remove.width).toBeCloseTo(removeSide, 0);
      expect(remove.height).toBeCloseTo(removeSide, 0);
    });
  }
}

for (const { called, viewport } of VIEWPORTS) {
  test(`ends each Side's total where the lines' amounts end at ${called}`, async ({ page }) => {
    const { scope, fields } = await arrangeNewEntry(page, 'Multi-line mode');
    await fillAmounts(fields, AMOUNTS);
    await page.setViewportSize(viewport);
    const [food, transportation, cash] = fields;
    if (transportation === undefined || cash === undefined) throw new Error('the Entry has three lines');

    for (const { field, total } of [
      { field: food, total: 'debit-total' },
      { field: transportation, total: 'debit-total' },
      { field: cash, total: 'credit-total' },
    ]) {
      await expect(field.clear).toBeVisible();
      expect(await contentEndOf(scope.getByTestId(total))).toBeCloseTo(await contentEndOf(field.input), 0);
    }
  });
}
