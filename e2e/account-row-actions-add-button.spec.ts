import { expect, test, type Locator, type Page } from '@playwright/test';
import { accountType, addGroup, addToGroupButton, boxOf, centre, headingRow, showSettings } from './accounts';
import { expectRightAfterName, firstAndLastLineOfText, rowName } from './ended-account-mark';
import { signIn } from './session';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

const SIZES = [
  { name: '390px', size: PHONE, button: 32 },
  { name: '719px', size: { width: 719, height: 900 }, button: 32 },
  { name: '720px', size: { width: 720, height: 900 }, button: 28 },
  { name: '1280px', size: WIDE, button: 28 },
] as const;

const SHORT = 'Bank';

const WITH_DESCRIPTION = 'Reserve';

const DESCRIPTION = 'Money set aside for the year';

const LONG = 'M'.repeat(40);

const NAME_TO_BUTTON = 12;

const BUTTON_TO_BUTTON = 12;

const SAME_LINE = 2;

type Layout = (typeof SIZES)[number];

async function showGroups(page: Page, layout: Layout): Promise<Locator> {
  await signIn(page);
  await addGroup(page, 'Assets', { name: SHORT });
  await addGroup(page, 'Assets', { name: WITH_DESCRIPTION, description: DESCRIPTION });
  await addGroup(page, 'Assets', { name: LONG });
  await page.setViewportSize(layout.size);
  await showSettings(page);
  return accountType(page, 'Assets');
}

async function expectSizeOf(button: Locator, side: number): Promise<void> {
  const box = await boxOf(button, 'the add button');
  expect(box.width, 'the add button is square').toBeCloseTo(side, 0);
  expect(box.height, 'the add button is square').toBeCloseTo(side, 0);
}

async function expectCentredOnLastLine(button: Locator, name: Locator): Promise<void> {
  const box = await boxOf(button, 'the add button');
  const lines = await name.evaluate(firstAndLastLineOfText);
  if (lines === null) throw new Error('the name has no text on screen');
  const middle = (lines.end.top + lines.end.bottom) / 2;
  expect(Math.abs(centre(box).y - middle), 'the add button is centred on the name').toBeLessThanOrEqual(SAME_LINE);
}

async function expectBesideName(button: Locator, name: Locator): Promise<void> {
  await expectRightAfterName(button, name);
  await expectCentredOnLastLine(button, name);
}

async function expectBesideWrappedName(button: Locator, name: Locator): Promise<void> {
  const buttonBox = await boxOf(button, 'the add button');
  const nameBox = await boxOf(name, 'the name');
  expect(buttonBox.x, 'the add button does not overlap the name').toBeGreaterThanOrEqual(nameBox.x + nameBox.width - 1);
  expect(buttonBox.x - (nameBox.x + nameBox.width), 'the add button stands right after the name').toBeLessThanOrEqual(NAME_TO_BUTTON);
  expect(Math.abs(centre(buttonBox).y - centre(nameBox).y), 'the add button is centred on the name').toBeLessThanOrEqual(SAME_LINE);
}

async function expectWholeName(name: Locator, heading: Locator): Promise<void> {
  const headingBox = await boxOf(heading, 'the heading row');
  const nameBox = await boxOf(name, 'the name');
  expect(nameBox.x, 'the name starts within the heading row').toBeGreaterThanOrEqual(headingBox.x);
  expect(nameBox.x + nameBox.width, 'the name ends within the heading row').toBeLessThanOrEqual(headingBox.x + headingBox.width);
  const clipped = await name.evaluate((each: { readonly scrollWidth: number; readonly clientWidth: number }) => each.scrollWidth > each.clientWidth + 1);
  expect(clipped, 'no part of the name is cut off').toBe(false);
}

async function expectOneLineWithin(heading: Locator, controls: readonly Locator[]): Promise<void> {
  const headingBox = await boxOf(heading, 'the heading row');
  const boxes = await Promise.all(controls.map((control) => boxOf(control, 'a button of the heading row')));
  const [first] = boxes;
  const line = first === undefined ? Number.NaN : centre(first).y;
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(headingBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(headingBox.x + headingBox.width);
    expect(Math.abs(centre(box).y - line)).toBeLessThan(box.height / 2);
    expect(box.y).toBeGreaterThanOrEqual(headingBox.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(headingBox.y + headingBox.height + 1);
  }
}

for (const layout of SIZES) {
  test.describe(`at ${layout.name}`, () => {
    test(`puts the add button of a group with a short name right after the name, ${String(layout.button)}px square`, async ({ page }) => {
      const assets = await showGroups(page, layout);
      const add = addToGroupButton(page, 'Assets', SHORT);

      await expectSizeOf(add, layout.button);
      await expectBesideName(add, rowName(assets, SHORT));
      await expectNoSidewaysScroll(page);
    });

    test('puts the add button of a group with a description beside its name, with the description below the name', async ({ page }) => {
      const assets = await showGroups(page, layout);
      const add = addToGroupButton(page, 'Assets', WITH_DESCRIPTION);
      const name = rowName(assets, WITH_DESCRIPTION);
      const description = headingRow(assets, WITH_DESCRIPTION).getByText(DESCRIPTION);

      await expectSizeOf(add, layout.button);
      await expectBesideName(add, name);
      const lines = await name.evaluate(firstAndLastLineOfText);
      const descriptionBox = await boxOf(description, 'the description');
      expect(descriptionBox.y, 'the description is below the name').toBeGreaterThanOrEqual((lines?.end.bottom ?? Number.NaN) - 1);
      await expectNoSidewaysScroll(page);
    });

    test('shows a long group name in full and keeps the add button, Edit and Delete on one line within the heading row', async ({ page }) => {
      const assets = await showGroups(page, layout);
      const heading = headingRow(assets, LONG);
      const add = addToGroupButton(page, 'Assets', LONG);
      const name = rowName(assets, LONG);

      await expectWholeName(name, heading);
      await expectOneLineWithin(heading, [
        add,
        heading.getByRole('button', { name: 'Edit', exact: true }),
        heading.getByRole('button', { name: 'Delete', exact: true }),
      ]);
      const lines = await name.evaluate(firstAndLastLineOfText);
      const wraps = lines !== null && lines.start.top !== lines.end.top;
      if (layout.size.width === PHONE.width) expect(wraps, 'a long name wraps at 390px').toBe(true);
      if (wraps) await expectBesideWrappedName(add, name);
      else await expectBesideName(add, name);
      await expectNoSidewaysScroll(page);
    });
  });
}

test('stands next to Edit, with a gap of no more than the buttons keep from each other, once a long name wraps at 390px', async ({ page }) => {
  const assets = await showGroups(page, SIZES[0]);
  const heading = headingRow(assets, LONG);
  const lines = await rowName(assets, LONG).evaluate(firstAndLastLineOfText);
  expect(lines !== null && lines.start.top !== lines.end.top, 'a long name wraps at 390px').toBe(true);
  const add = await boxOf(addToGroupButton(page, 'Assets', LONG), 'the add button');
  const edit = await boxOf(heading.getByRole('button', { name: 'Edit', exact: true }), 'Edit');

  expect(edit.x - (add.x + add.width), 'the add button stands next to Edit').toBeGreaterThanOrEqual(-1);
  expect(edit.x - (add.x + add.width), 'the add button stands next to Edit').toBeLessThanOrEqual(BUTTON_TO_BUTTON);
});

test('keeps the add button of a group with a description at the same place after its name as one without', async ({ page }) => {
  const assets = await showGroups(page, SIZES[3]);
  const gapOf = async (group: string): Promise<number> => {
    const add = await boxOf(addToGroupButton(page, 'Assets', group), 'the add button');
    const lines = await rowName(assets, group).evaluate(firstAndLastLineOfText);
    if (lines === null) throw new Error('the name has no text on screen');
    return add.x - lines.end.right;
  };

  expect(Math.abs((await gapOf(WITH_DESCRIPTION)) - (await gapOf(SHORT)))).toBeLessThanOrEqual(1);
});
