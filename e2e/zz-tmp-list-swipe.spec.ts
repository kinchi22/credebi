import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { shownDay } from './day-input';
import { animationsSeen, recordSlides } from './animations';
import {
  AMOUNT,
  accountChoice,
  accountSheet,
  closeButton,
  DAY,
  fillHeading,
  headingShowing,
  listedEntry,
  openEntryForm,
  openTwoLineAccountSheet,
  postEntries,
  saveEdit,
  SIDES,
  submit,
  titleField,
  twoLine,
} from './entries';
import { signIn } from './session';
import { LEFT, RIGHT, swipe, tap, type Swipe } from './swipe';
import { selectTab, tabOf, tabpanelOf } from './tabs';
import { PHONE, WIDE, WIDE_BELOW_SPLIT, waitFrames } from './viewport';
import {
  ORIGINAL_TITLE,
  KIT_OF,
  MODES,
  PLACES,
  TWO_LINE,
  accountSheetOnPhone,
  editDialogOnPhone,
  expectShowing,
  firstOf,
  lastOf,
  pickerBelowSplit,
  secondOf,
  showFirst,
  type Draft,
  type Kit,
} from './sheet-tab-places';

for (const place of PLACES.filter((each) => each.names.includes('Recurring entries'))) {
  const { name, names } = place;
  const first = firstOf(names);
  const second = secondOf(names);
  const last = lastOf(names);

  test(`moves one tab per swipe in ${name}, left to the next and right to the previous, and never past either end`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);

    await swipe(panel, { dx: RIGHT });
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    for (const next of names.slice(1)) {
      await swipe(panel, { dx: LEFT });
      await expectShowing(root, names, next);
    }
    await swipe(panel, { dx: LEFT });
    await waitFrames(page, 10);
    await expectShowing(root, names, last);

    for (const previous of names.slice(0, -1).reverse()) {
      await swipe(panel, { dx: RIGHT });
      await expectShowing(root, names, previous);
    }
    await swipe(panel, { dx: RIGHT });
    await waitFrames(page, 10);
    await expectShowing(root, names, first);
  });

  test(`changes nothing in ${name} for a swipe that is short, mostly vertical, cancelled, started at a screen edge, on a mouse or a pen, and still switches for one that is not`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const panel = tabpanelOf(root);
    const width = (page.viewportSize() ?? PHONE).width;
    const ignored: readonly (readonly [string, Swipe])[] = [
      ['short of a third of the width and slower than a flick', { dx: -40, over: 400 }],
      ['under 1.5 times as far across as down', { dx: LEFT, dy: 70 }],
      ['vertical', { dx: 0, dy: 120 }],
      ['cancelled', { dx: LEFT, cancel: true }],
      ['from the right edge', { dx: LEFT, from: { x: width - 20, y: 300 } }],
      ['by mouse', { dx: LEFT, pointer: 'mouse' }],
      ['by pen', { dx: LEFT, pointer: 'pen' }],
    ];

    for (const [what, gesture] of ignored) {
      await test.step(`a swipe ${what}`, async () => {
        await swipe(panel, gesture);
        await waitFrames(page, 10);
        await expectShowing(root, names, first);
      });
    }

    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    await swipe(panel, { dx: RIGHT, from: { x: 20, y: 300 } });
    await waitFrames(page, 10);
    await expectShowing(root, names, last);

    await showFirst(names, root);
    await swipe(panel, { dx: LEFT });
    await expectShowing(root, names, second);
  });

  test(`changes nothing in ${name} for a swipe that starts on the tab strip${place.find === undefined ? '' : ' or on Find an account'}, and still switches for one on the panel`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const outside = [root.getByRole('tablist'), ...(place.find === undefined ? [] : [place.find(root)])];

    for (const target of outside) {
      await swipe(target, { dx: LEFT });
      await waitFrames(page, 10);
      await expectShowing(root, names, first);
    }

    await swipe(tabpanelOf(root), { dx: LEFT });
    await expectShowing(root, names, second);
  });

  test(`switches tabs in ${name} on a tap, and on the arrow keys, the selected tab and the visible tabpanel agreeing`, async ({ page }) => {
    const root = await place.open(page);
    await showFirst(names, root);

    await tabOf(root, second).click();
    await expectShowing(root, names, second);

    await tabOf(root, second).press('ArrowLeft');
    await expectShowing(root, names, first);
    await tabOf(root, first).press('ArrowRight');
    await expectShowing(root, names, second);
  });

}

