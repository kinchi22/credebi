import { test } from '@playwright/test';
import { boxOf, centre } from './accounts';
import {
  everyRow,
  expectActionsShown,
  expectActionsHidden,
  expectEveryActionDrawn,
  expectIdle,
  expectNamedWhileHidden,
  expectOnlyRevealed,
  expectShownAtAllTimes,
  expectUntinted,
  openActionRows,
  parkPointer,
  pointAt,
  tabTo,
  TALL,
} from './account-row-actions';
import { PHONE, WIDE } from './viewport';

const BELOW_WIDE = { width: 719, height: TALL } as const;

const FROM_WIDE = { width: 720, height: TALL } as const;

const TABLET = { width: 1024, height: TALL } as const;

const PHONE_TALL = { width: PHONE.width, height: TALL } as const;

const WIDE_TALL = { width: WIDE.width, height: TALL } as const;

const ALWAYS_SHOWN = [
  { name: 'a fine pointer at 719px', size: BELOW_WIDE, hasTouch: false },
  { name: 'a phone at 390px', size: PHONE_TALL, hasTouch: true },
  { name: 'a wide touch device at 1024px', size: TABLET, hasTouch: true },
] as const;

const REVEALING = [
  { name: 'a fine pointer at 720px', size: FROM_WIDE },
  { name: 'a fine pointer at 1280px', size: WIDE_TALL },
] as const;

for (const { name, size, hasTouch } of ALWAYS_SHOWN) {
  test.describe(`on ${name}`, () => {
    test.use({ viewport: size, hasTouch });

    test('shows Edit and Delete of every row without pointing or focusing, and tints no row', async ({ page }) => {
      const rows = await openActionRows(page, size);
      await parkPointer(page);

      for (const each of everyRow(rows)) {
        await expectActionsShown(each);
        await expectUntinted(page, each);
        await expectNamedWhileHidden(each);
      }
      await expectEveryActionDrawn(page, 1);
    });

    test('still tints no row and shows every Edit and Delete once a row is pointed at, tapped or focused', async ({ page }) => {
      const rows = await openActionRows(page, size);

      if (hasTouch) {
        const at = centre(await boxOf(rows.outside.label, 'the name of an Account'));
        await page.touchscreen.tap(at.x, at.y);
      } else {
        await pointAt(page, rows.outside);
      }
      for (const each of everyRow(rows)) await expectUntinted(page, each);
      await expectEveryActionDrawn(page, 1);

      await tabTo(page, rows.group.edit);
      for (const each of everyRow(rows)) await expectUntinted(page, each);
      await expectEveryActionDrawn(page, 1);
    });

    test('shows the grip, the add button of a group and the archive-box button of an ended Account', async ({ page }) => {
      const rows = await openActionRows(page, size);
      await parkPointer(page);

      for (const each of everyRow(rows)) await expectShownAtAllTimes(each);
    });
  });
}

for (const { name, size } of REVEALING) {
  test.describe(`on ${name}`, () => {
    test.use({ viewport: size, hasTouch: false });

    test('hides Edit and Delete and tints no row until a row is pointed at, then reveals that row alone', async ({ page }) => {
      const rows = await openActionRows(page, size);
      await parkPointer(page);
      for (const each of everyRow(rows)) await expectIdle(page, each);

      await pointAt(page, rows.group);
      await expectOnlyRevealed(page, rows, [rows.group]);
    });

    test('reveals a row for keyboard focus, and keeps the hidden buttons named', async ({ page }) => {
      const rows = await openActionRows(page, size);
      await parkPointer(page);
      await expectActionsHidden(rows.inGroup);
      await expectNamedWhileHidden(rows.inGroup);

      await tabTo(page, rows.inGroup.delete);
      await expectOnlyRevealed(page, rows, [rows.inGroup]);
    });

    test('shows the grip, the add button of a group and the archive-box button of an ended Account at all times', async ({ page }) => {
      const rows = await openActionRows(page, size);
      await parkPointer(page);
      for (const each of everyRow(rows)) await expectShownAtAllTimes(each);

      await pointAt(page, rows.emptyGroup);
      for (const each of everyRow(rows)) await expectShownAtAllTimes(each);

      await tabTo(page, rows.outside.delete);
      for (const each of everyRow(rows)) await expectShownAtAllTimes(each);
    });
  });
}
