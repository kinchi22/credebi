import { test, expect, type Locator } from '@playwright/test';
import { type SheetCase } from './sheet-tab-swipe-cases';
import { animationsSeen, recordSlides } from './animations';
import { boxOf } from './accounts';
import {
  CAUSE_KINDS,
  at,
  expectShowing,
  firstOf,
  keptAt,
  lastOf,
  secondOf,
  showFirst,
  type Place,
  type SheetCaseKind,
} from './sheet-tab-places';
import {
  ANY_PANEL,
  EDGE_RESISTANCE,
  LOCK_MOVE_PX,
  SETTLE_MS,
  SLOW_PX_PER_MS,
  areaHeight,
  expectUnreachable,
  heightOf,
  leftOf,
  panelId,
  panelWith,
  panelsExposed,
  panelsShown,
  scrollOf,
  scrollRange,
  scrollTo,
  trackHeights,
  trackLefts,
  widthOf,
  type Tracked,
} from './sheet-panels';
import { LEFT, hold, swipe, tap } from './swipe';
import { expectTabSelected, tabOf, tabpanelOf } from './tabs';
import { PHONE, waitFrames } from './viewport';

const HELD_PX = 100;

const PANELS_WATCHED_MS = 1500;

const FLICK_PX = 40;

const FLICK_MS = 40;

const FLICK_BACK_PX = 80;

const FLICK_BACK_MS = 60;

const TRAVEL_PX = 8;

const NEAR_PX = 3;

const DEBIT_SCROLL = 60;

const CREDIT_SCROLL = 30;

const slowOver = (distance: number): number => Math.abs(distance) / SLOW_PX_PER_MS;

const pastAThird = (width: number): number => Math.ceil((width / 3) * 1.3);

const shortOfAThird = (width: number): number => Math.floor((width / 3) * 0.5);

function finite(seen: Tracked, id: string): readonly number[] {
  return (seen[id] ?? []).filter((left) => Number.isFinite(left));
}

function farthest(seen: Tracked, id: string, rest: 'first' | 'last'): number {
  const lefts = finite(seen, id);
  const origin = rest === 'first' ? lefts[0] : lefts.at(-1);
  if (origin === undefined) throw new Error(`the panel ${id} was never on screen while it was watched`);
  return lefts
    .map((left) => left - origin)
    .reduce((far, offset) => (Math.abs(offset) > Math.abs(far) ? offset : far), 0);
}

function sideOf(far: number): number {
  return Math.abs(far) < TRAVEL_PX ? 0 : Math.sign(far);
}

async function expectNear(read: () => Promise<number>, target: number, within = NEAR_PX): Promise<void> {
  const distance = async (): Promise<number> => {
    try {
      return Math.abs((await read()) - target);
    } catch {
      return Number.POSITIVE_INFINITY;
    }
  };
  await expect.poll(distance, { timeout: 4000 }).toBeLessThanOrEqual(within);
}

async function expectScroll(panel: Locator, top: number): Promise<void> {
  await expectNear(() => scrollOf(panel), top, 1);
}

async function selectedTab(root: Locator, names: readonly string[]): Promise<string> {
  const selected: string[] = [];
  for (const each of names) {
    if ((await tabOf(root, each).getAttribute('aria-selected')) === 'true') selected.push(each);
  }
  if (selected.length !== 1) throw new Error(`${String(selected.length)} tabs are selected in ${names.join(', ')}`);
  return at(selected, 0);
}

function expectSettledFrom(seen: Tracked, id: string, from: number, to: number): void {
  const lefts = finite(seen, id);
  const between = lefts.filter((left) => Math.abs(left - from) > NEAR_PX && Math.abs(left - to) > NEAR_PX);
  expect(between.length, 'the panel passes between where it was let go and where it rests').toBeGreaterThan(0);
  expect(Math.max(...lefts)).toBeLessThanOrEqual(Math.max(from, to) + 1);
  expect(Math.min(...lefts)).toBeGreaterThanOrEqual(Math.min(from, to) - 1);
}

async function centreOf(panel: Locator): Promise<{ x: number; y: number }> {
  const box = await boxOf(panel, 'the panel a touch starts on');
  return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 120) };
}

export function dragCases(place: Place): readonly SheetCase[] {
  const cases: SheetCase[] = [];
  const add = (title: string, run: SheetCase['run'], kind: SheetCaseKind): void => {
    cases.push({ title, run, kind });
  };
  const { name, names } = place;
  const first = firstOf(names);
  const second = secondOf(names);
  const last = lastOf(names);
  const before = at(names, names.length - 2);

  add(`moves the shown panel of ${name} one for one with a held drag and shows the next panel beside it, the selected tab unchanged until the finger lifts`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const next = panelWith(root, await panelId(root, second));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_MOVE_PX);
    await drag.to(-LOCK_MOVE_PX - HELD_PX);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await expectNear(() => leftOf(next), rest + width - HELD_PX);
    await expectTabSelected(root, names, first);

    await drag.to(-LOCK_MOVE_PX - 40);
    await expectNear(() => leftOf(shown), rest - 40);
    await expectNear(() => leftOf(next), rest + width - 40);
    await drag.to(-LOCK_MOVE_PX);
    await expectNear(() => leftOf(shown), rest);
    await drag.release();
    await expectShowing(root, names, first);
    await expectNear(() => leftOf(shown), rest);
  }, 'shared');

  add(`shows the previous panel of ${name} beside the shown one, to its left, while a drag towards it is held`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    const shown = panelWith(root, await panelId(root, last));
    const previous = panelWith(root, await panelId(root, before));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(LOCK_MOVE_PX);
    await drag.to(LOCK_MOVE_PX + HELD_PX);
    await expectNear(() => leftOf(shown), rest + HELD_PX);
    await expectNear(() => leftOf(previous), rest - width + HELD_PX);
    await expectTabSelected(root, names, last);
    await drag.cancel();
    await expectNear(() => leftOf(shown), rest);
  }, 'shared');

  add(`switches ${name} on a slow release well past a third of the panel area's width and returns on one well short of it`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const width = await widthOf(tabpanelOf(root));

    await test.step('well short of a third', async () => {
      const short = shortOfAThird(width);
      await swipe(tabpanelOf(root), { dx: -short, over: slowOver(short) });
      await waitFrames(page, 20);
      await expectShowing(root, names, first);
    });

    await test.step('well past a third', async () => {
      const past = pastAThird(width);
      await swipe(tabpanelOf(root), { dx: -past, over: slowOver(past) });
      await expectShowing(root, names, second);
    });

    await test.step('well past a third the other way', async () => {
      const past = pastAThird(width);
      await swipe(tabpanelOf(root), { dx: past, over: slowOver(past) });
      await expectShowing(root, names, first);
    });
  }, 'shared');

  add(`switches ${name} on a flick short of a third of the width, and returns on a flick back however far the finger had gone`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const width = await widthOf(tabpanelOf(root));
    const far = Math.ceil(width / 3) + 2 * FLICK_BACK_PX;

    const back = await hold(tabpanelOf(root));
    await back.to(-LOCK_MOVE_PX);
    await back.to(-far, 0, slowOver(far));
    await back.releaseAfter(-far + FLICK_BACK_PX, 0, FLICK_BACK_MS);
    await waitFrames(page, 20);
    await expectShowing(root, names, first);

    await swipe(tabpanelOf(root), { dx: -FLICK_PX, over: FLICK_MS });
    await expectShowing(root, names, second);
  }, 'shared');

  add(`gives a quarter as far as the finger past the first tab of ${name}, shows no other panel, and returns on release`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(LOCK_MOVE_PX);
    await drag.to(LOCK_MOVE_PX + HELD_PX);
    await expectNear(() => leftOf(shown), rest + HELD_PX * EDGE_RESISTANCE);
    expect(await panelsShown(root)).toBe(1);
    await drag.release();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);
  }, 'shared');

  add(`gives a quarter as far as the finger past the last tab of ${name}, shows no other panel, and returns on release`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await tabOf(root, last).click();
    await expectShowing(root, names, last);
    const shown = panelWith(root, await panelId(root, last));
    const rest = await leftOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_MOVE_PX);
    await drag.to(-LOCK_MOVE_PX - HELD_PX);
    await expectNear(() => leftOf(shown), rest - HELD_PX * EDGE_RESISTANCE);
    expect(await panelsShown(root)).toBe(1);
    await drag.release();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, last);
  }, 'shared');

  add(`settles the panels of ${name} from where the finger left them, to a return and to a switch`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const outgoingId = await panelId(root, first);
    const incomingId = await panelId(root, second);
    const shown = panelWith(root, outgoingId);
    const incoming = panelWith(root, incomingId);
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const returning = shortOfAThird(width);
    const short = await hold(tabpanelOf(root));
    await short.to(-LOCK_MOVE_PX);
    await short.to(-returning, 0, slowOver(returning));
    await expectNear(() => leftOf(shown), rest - (returning - LOCK_MOVE_PX));
    await waitFrames(page, 10);
    const released = await leftOf(shown);
    const settling = trackLefts(page, [outgoingId], SETTLE_MS * 3);
    await short.release();
    expectSettledFrom(await settling, outgoingId, released, rest);
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);

    const switching = pastAThird(width);
    const long = await hold(tabpanelOf(root));
    await long.to(-LOCK_MOVE_PX);
    await long.to(-switching, 0, slowOver(switching));
    await expectNear(() => leftOf(shown), rest - (switching - LOCK_MOVE_PX));
    await expectNear(() => leftOf(incoming), rest + width - (switching - LOCK_MOVE_PX));
    await waitFrames(page, 10);
    const incomingLetGo = await leftOf(incoming);
    const outgoingLetGo = await leftOf(shown);
    const settled = trackLefts(page, [outgoingId, incomingId], SETTLE_MS * 3);
    await long.release();
    const seen = await settled;
    expectSettledFrom(seen, incomingId, incomingLetGo, rest);
    expectSettledFrom(seen, outgoingId, outgoingLetGo, rest - width);
    await expectNear(() => leftOf(incoming), rest);
    await expectShowing(root, names, second);
  }, 'settle');

  add(`finishes a settle of ${name} at once when a new touch lands during it, and takes that touch`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const next = panelWith(root, await panelId(root, second));
    const rest = await leftOf(shown);
    const from = await centreOf(shown);

    await swipe(tabpanelOf(root), { dx: -FLICK_PX, over: FLICK_MS, from });
    const touch = await hold(next, { from });
    expect(Math.abs((await leftOf(next)) - rest), 'the settle is finished the moment the touch lands').toBeLessThan(
      NEAR_PX,
    );
    await touch.to(LOCK_MOVE_PX);
    await touch.to(LOCK_MOVE_PX + HELD_PX);
    await expectNear(() => leftOf(next), rest + HELD_PX);
    await expectTabSelected(root, names, second);
    await touch.cancel();
    await expectNear(() => leftOf(next), rest);
  }, 'shared');

  add(`ignores a gesture of ${name} that is mostly vertical when it has moved 10px, to its end, and keeps one that locked as horizontal locked however it moves`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);

    const vertical = await hold(tabpanelOf(root));
    await vertical.to(0, 20);
    await vertical.to(-200, 20);
    await waitFrames(page, 10);
    expect(Math.abs((await leftOf(shown)) - rest)).toBeLessThan(1);
    expect(await panelsShown(root)).toBe(1);
    await vertical.release();
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    const sideways = await hold(tabpanelOf(root));
    await sideways.to(-LOCK_MOVE_PX, 0);
    await sideways.to(-LOCK_MOVE_PX - HELD_PX, 300);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await sideways.to(-LOCK_MOVE_PX - HELD_PX, 0);
    await sideways.cancel();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);
  }, 'shared');

  add(`returns ${name} to the shown tab for a cancelled gesture and for a second finger, and switches nothing`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const rest = await leftOf(shown);

    const cancelled = await hold(tabpanelOf(root));
    await cancelled.to(-LOCK_MOVE_PX);
    await cancelled.to(-LOCK_MOVE_PX - HELD_PX, 0, 100);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await cancelled.cancel();
    await expectNear(() => leftOf(shown), rest);
    await expectShowing(root, names, first);

    const touched = await hold(tabpanelOf(root));
    await touched.to(-LOCK_MOVE_PX);
    await touched.to(-LOCK_MOVE_PX - HELD_PX, 0, 100);
    await expectNear(() => leftOf(shown), rest - HELD_PX);
    await touched.secondFinger();
    await expectNear(() => leftOf(shown), rest);
    await touched.release();
    await waitFrames(page, 20);
    await expectShowing(root, names, first);
  }, 'shared');

  add(`exposes only the selected tab's panel of ${name} to focus, a press and assistive technology while the next one is visible beside it`, async ({
    page,
  }) => {
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const next = panelWith(root, await panelId(root, second));
    const rest = await leftOf(shown);
    const width = await widthOf(shown);

    const drag = await hold(tabpanelOf(root));
    await drag.to(-LOCK_MOVE_PX);
    await drag.to(-LOCK_MOVE_PX - HELD_PX);
    await expectNear(() => leftOf(next), rest + width - HELD_PX);
    expect(await panelsShown(root), 'the next panel is visible beside the shown one').toBe(2);
    expect(await panelsExposed(root)).toBe(1);
    await expectUnreachable(next);
    await drag.cancel();
  }, 'shared');

  add(`follows nothing and switches immediately in ${name} when the User prefers reduced motion, on the same rules at release`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const root = await place.open(page);
    await showFirst(names, root);
    const shown = panelWith(root, await panelId(root, first));
    const nextId = await panelId(root, second);
    const rest = await leftOf(shown);
    const width = await widthOf(shown);
    await recordSlides(page);

    const held = await hold(tabpanelOf(root));
    await held.to(-LOCK_MOVE_PX);
    await held.to(-LOCK_MOVE_PX - HELD_PX, 0, 300);
    await waitFrames(page, 10);
    expect(Math.abs((await leftOf(shown)) - rest)).toBeLessThan(1);
    expect(await panelsShown(root)).toBe(1);
    await held.cancel();
    await expectShowing(root, names, first);

    const short = shortOfAThird(width);
    await swipe(tabpanelOf(root), { dx: -short, over: slowOver(short) });
    await waitFrames(page, 10);
    await expectShowing(root, names, first);

    const past = pastAThird(width);
    const release = await hold(tabpanelOf(root));
    await release.to(-LOCK_MOVE_PX);
    await release.to(-past, 0, slowOver(past));
    const moving = trackLefts(page, [nextId], SETTLE_MS * 2);
    await release.release();
    await expectShowing(root, names, second);
    const seen = await moving;
    expect(finite(seen, nextId).length, 'the incoming panel was watched').toBeGreaterThan(0);
    expect(Math.abs(farthest(seen, nextId, 'last'))).toBeLessThan(1);
    expect(await animationsSeen(page)).toBe(0);
  }, 'shared');

  if (place.reopen !== undefined) {
    const reopen = place.reopen;

    add(`switches nothing in ${name} when it closes during a drag, and opens again with its panels at rest`, async ({
      page,
    }) => {
      const root = await place.open(page);
      const opened = await selectedTab(root, names);
      const towards = names.indexOf(opened) < names.length - 1 ? -1 : 1;
      const shown = panelWith(root, await panelId(root, opened));
      const rest = await leftOf(shown);

      const drag = await hold(tabpanelOf(root));
      await drag.to(towards * LOCK_MOVE_PX);
      await drag.to(towards * (LOCK_MOVE_PX + HELD_PX));
      await expectNear(() => leftOf(shown), rest + towards * HELD_PX);
      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();
      await drag.release();

      const again = await reopen(page);
      await expectShowing(again, names, opened);
      expect(await panelsShown(again)).toBe(1);
      const reshown = panelWith(again, await panelId(again, opened));
      await expectNear(() => leftOf(reshown), rest);
    }, 'close during a drag');

    add(`opens ${name} without sliding its panels, after it closed on another tab`, async ({ page }) => {
      const root = await place.open(page);
      await tabOf(root, last).click();
      await expectShowing(root, names, last);
      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();

      const watching = trackLefts(page, [ANY_PANEL], 600);
      await reopen(page);
      const seen = await watching;
      expect(finite(seen, ANY_PANEL).length, 'the panel was on screen while the sheet opened').toBeGreaterThan(0);
      expect(Math.abs(farthest(seen, ANY_PANEL, 'last'))).toBeLessThan(1);
    }, 'open without sliding');
  }

  if (place.bar === true) {
    add(`changes nothing in ${name} for a swipe that starts on the sheet's bar`, async ({ page }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const bar = root.getByRole('heading', { level: 2 }).first().locator('xpath=..');

      await swipe(bar, { dx: LEFT });
      await waitFrames(page, 20);
      await expectShowing(root, names, first);
      await swipe(tabpanelOf(root), { dx: LEFT });
      await expectShowing(root, names, second);
    }, 'bar swipe');
  }

  if (place.chip !== undefined) {
    const chip = place.chip;

    add(`does not choose an Account in ${name} when a gesture that starts on it locks and returns, and a tap still does`, async ({
      page,
    }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const account = chip(root);
      const panel = tabpanelOf(root);
      const short = shortOfAThird(await widthOf(panel));

      await swipe(account, { dx: -short, over: slowOver(short), click: true }, panel);
      await waitFrames(page, 20);
      await expectShowing(root, names, first);
      await expect(account).not.toBeChecked();

      await tap(account, panel);
      await tabOf(root, first).click();
      await expectShowing(root, names, first);
      await expect(account).toBeChecked();
    }, 'shared');
  }

  if (names.length > 2) {
    add(`moves only the two panels involved in ${name} when a tap goes between tabs that are not neighbours`, async ({
      page,
    }) => {
      const root = await place.open(page);
      await showFirst(names, root);
      const ids = await Promise.all(names.map((each) => panelId(root, each)));
      await waitFrames(page, 20);

      const moving = trackLefts(page, ids, 700);
      await tabOf(root, last).click();
      await expectShowing(root, names, last);
      const seen = await moving;

      expect(sideOf(farthest(seen, at(ids, 0), 'first'))).toBe(-1);
      expect(sideOf(farthest(seen, at(ids, ids.length - 1), 'last'))).toBe(1);
      for (const between of ids.slice(1, -1)) {
        const lefts = finite(seen, between);
        expect(Math.max(...lefts) - Math.min(...lefts), 'a panel between the two tabs never moves').toBeLessThan(1);
      }
    }, 'non-neighbour tap');
  }

  if (place.varies === true) {
    add(`keeps the panel area of ${name} at the shown panel's height during a drag and eases to the new panel's height as a switch settles`, async ({
      page,
    }) => {
      const root = await place.open(page);
      const heights: number[] = [];
      for (const each of names) {
        await tabOf(root, each).click();
        await expectShowing(root, names, each);
        heights.push(await heightOf(tabpanelOf(root)));
      }
      const gaps = heights.slice(1).map((height, index) => Math.abs(height - at(heights, index)));
      const widest = Math.max(...gaps);
      expect(widest, 'two neighbouring tabs differ in height').toBeGreaterThan(TRAVEL_PX);
      const from = gaps.indexOf(widest);
      const shownName = at(names, from);
      const nextName = at(names, from + 1);
      const shownHeight = at(heights, from);
      const nextHeight = at(heights, from + 1);

      await tabOf(root, shownName).click();
      await expectShowing(root, names, shownName);
      const shown = panelWith(root, await panelId(root, shownName));
      const nextId = await panelId(root, nextName);
      const next = panelWith(root, nextId);

      const rest = await leftOf(shown);
      const width = await widthOf(shown);

      const drag = await hold(tabpanelOf(root));
      await drag.to(-LOCK_MOVE_PX);
      await drag.to(-LOCK_MOVE_PX - HELD_PX);
      await expectNear(() => leftOf(next), rest + width - HELD_PX);
      await expectNear(() => areaHeight(shown), shownHeight, 1);
      await drag.cancel();
      await expectShowing(root, names, shownName);
      await expectNear(() => areaHeight(shown), shownHeight, 1);

      const easing = trackHeights(page, nextId, SETTLE_MS * 3);
      await tabOf(root, nextName).click();
      await expectShowing(root, names, nextName);
      const area = await easing;
      expect(area.some((height) => Math.abs(height - shownHeight) > 2 && Math.abs(height - nextHeight) > 2)).toBe(true);
      expect(Math.abs((area.at(-1) ?? Number.NaN) - nextHeight)).toBeLessThanOrEqual(1);
    }, 'panel height');
  }

  if (place.scrolls === true) {
    add(`keeps each Side's own scroll position in ${name} while it is open, starts each at its top, and forgets both once it closes`, async ({
      page,
    }) => {
      const reopen = place.reopen;
      if (reopen === undefined) throw new Error(`${name} cannot be opened again`);
      const root = await place.open(page);
      await page.setViewportSize({ width: PHONE.width, height: 480 });
      await showFirst(names, root);
      const debit = panelWith(root, await panelId(root, first));
      const credit = panelWith(root, await panelId(root, second));
      expect(await scrollRange(debit), 'the Debit panel is long enough to scroll').toBeGreaterThan(DEBIT_SCROLL);
      await scrollTo(debit, DEBIT_SCROLL);
      const rest = await leftOf(debit);
      const width = await widthOf(debit);

      const drag = await hold(tabpanelOf(root));
      await drag.to(-LOCK_MOVE_PX);
      await drag.to(-LOCK_MOVE_PX - HELD_PX);
      await expectNear(() => leftOf(credit), rest + width - HELD_PX);
      expect(await scrollOf(credit), 'Credit shows at its top beside a scrolled Debit').toBe(0);
      await expectScroll(debit, DEBIT_SCROLL);
      await drag.cancel();

      await tabOf(root, second).click();
      await expectShowing(root, names, second);
      expect(await scrollOf(credit)).toBe(0);
      expect(await scrollRange(credit), 'the Credit panel is long enough to scroll').toBeGreaterThan(CREDIT_SCROLL);
      await scrollTo(credit, CREDIT_SCROLL);

      await tabOf(root, first).click();
      await expectShowing(root, names, first);
      await expectScroll(debit, DEBIT_SCROLL);
      await tabOf(root, second).click();
      await expectShowing(root, names, second);
      await expectScroll(credit, CREDIT_SCROLL);

      await page.keyboard.press('Escape');
      await expect(root).toBeHidden();
      const again = await reopen(page);
      await showFirst(names, again);
      expect(await scrollOf(panelWith(again, await panelId(again, first)))).toBe(0);
      await tabOf(again, second).click();
      await expectShowing(again, names, second);
      expect(await scrollOf(panelWith(again, await panelId(again, second)))).toBe(0);
    }, 'shared');
  }

  for (const kind of CAUSE_KINDS.filter((each) => each.applies(place))) {
    for (const forward of [true, false]) {
      const from = forward ? first : second;
      const to = forward ? second : first;
      const direction = forward ? 'a later tab, from the right' : 'an earlier tab, from the left';

      add(`moves both panels of ${name} together, the outgoing leaving as the incoming enters from its tab's side, when ${kind.name} moves to ${direction}, and moves nothing when the User prefers reduced motion`, async ({
        page,
      }) => {
        const root = await place.open(page);
        await kind.prepare?.(place, root, forward);
        await tabOf(root, from).click();
        await expectShowing(root, names, from);
        const outgoing = await panelId(root, from);
        const incoming = await panelId(root, to);
        await waitFrames(page, 40);
        await recordSlides(page);

        const moving = trackLefts(page, [outgoing, incoming], PANELS_WATCHED_MS);
        await kind.run(place, root, forward, 0);
        await expectShowing(root, names, to);
        const seen = await moving;
        expect(await animationsSeen(page), 'the recorder sees the slide').toBeGreaterThan(0);
        expect(sideOf(farthest(seen, outgoing, 'first'))).toBe(forward ? -1 : 1);
        expect(sideOf(farthest(seen, incoming, 'last'))).toBe(forward ? 1 : -1);

        await tabOf(root, from).click();
        await expectShowing(root, names, from);
        await waitFrames(page, 60);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await recordSlides(page);
        const still = trackLefts(page, [outgoing, incoming], PANELS_WATCHED_MS);
        await kind.run(place, root, forward, 1);
        await expectShowing(root, names, to);
        const none = await still;
        expect(finite(none, incoming).length, 'the incoming panel was watched').toBeGreaterThan(0);
        expect(Math.abs(farthest(none, outgoing, 'first'))).toBeLessThan(1);
        expect(Math.abs(farthest(none, incoming, 'last'))).toBeLessThan(1);
        expect(await animationsSeen(page)).toBe(0);
      }, kind.name);
    }
  }

  return keptAt(place, cases);
}
