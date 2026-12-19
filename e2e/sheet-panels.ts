import { expect, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { tabOf } from './tabs';

export const SETTLE_MS = 200;

export const LOCK_MOVE_PX = 10;

export const EDGE_RESISTANCE = 0.25;

export const SLOW_PX_PER_MS = 0.1;

export type Tracked = Readonly<Record<string, readonly number[]>>;

const AREA = `(element) => {
  let holder = element;
  while (holder !== null && getComputedStyle(holder).touchAction !== 'pan-y') holder = holder.parentElement;
  return holder;
}`;

const SCROLLER = `(element) => {
  let holder = element;
  while (holder !== null && !['auto', 'scroll'].includes(getComputedStyle(holder).overflowY)) holder = holder.parentElement;
  return holder;
}`;

export async function panelId(root: Locator, name: string): Promise<string> {
  const id = await tabOf(root, name).getAttribute('aria-controls');
  if (id === null) throw new Error(`the tab ${name} controls no panel`);
  return id;
}

export const panelWith = (root: Locator, id: string): Locator => root.locator(`[id="${id}"]`);

export async function leftOf(panel: Locator): Promise<number> {
  return (await boxOf(panel, 'a sheet panel')).x;
}

export async function widthOf(panel: Locator): Promise<number> {
  return (await boxOf(panel, 'a sheet panel')).width;
}

export async function heightOf(panel: Locator): Promise<number> {
  return (await boxOf(panel, 'a sheet panel')).height;
}

const PANEL_IN_AREA = `(panel) => {
  const area = (${AREA})(panel);
  if (area === null || !panel.checkVisibility({ visibilityProperty: true })) return false;
  const box = panel.getBoundingClientRect();
  const frame = area.getBoundingClientRect();
  return Math.min(box.right, frame.right) - Math.max(box.left, frame.left) > 1;
}`;

export async function panelsShown(root: Locator): Promise<number> {
  return Number(
    await root.locator('[role="tabpanel"]').evaluateAll(`(panels) => panels.filter(${PANEL_IN_AREA}).length`),
  );
}

export async function panelsExposed(root: Locator): Promise<number> {
  return Number(
    await root
      .locator('[role="tabpanel"]')
      .evaluateAll(
        `(panels) => panels.filter((panel) => (${PANEL_IN_AREA})(panel) && panel.closest('[inert], [aria-hidden="true"]') === null).length`,
      ),
  );
}

export async function trackLefts(page: Page, ids: readonly string[], ms: number): Promise<Tracked> {
  return page.evaluate<Tracked>(`new Promise((resolve) => {
    const wanted = ${JSON.stringify(ids)};
    const lefts = {};
    for (const id of wanted) lefts[id] = [];
    const begin = performance.now();
    const look = () => {
      for (const id of wanted) {
        const element = document.getElementById(id);
        const visible = element !== null && element.getClientRects().length > 0;
        lefts[id].push(visible ? element.getBoundingClientRect().left : Number.NaN);
      }
      if (performance.now() - begin < ${String(ms)}) requestAnimationFrame(look);
      else resolve(lefts);
    };
    look();
  })`);
}

export async function trackHeights(page: Page, id: string, ms: number): Promise<readonly number[]> {
  return page.evaluate<readonly number[]>(`new Promise((resolve) => {
    const area = ${AREA};
    const heights = [];
    const begin = performance.now();
    const look = () => {
      const holder = area(document.getElementById(${JSON.stringify(id)}));
      if (holder !== null) heights.push(holder.getBoundingClientRect().height);
      if (performance.now() - begin < ${String(ms)}) requestAnimationFrame(look);
      else resolve(heights);
    };
    look();
  })`);
}

export async function areaHeight(panel: Locator): Promise<number> {
  return Number(
    await panel.evaluate(`(element) => {
      const holder = (${AREA})(element);
      if (holder === null) throw new Error('the panel sits in no area that pans vertically only');
      return holder.getBoundingClientRect().height;
    }`),
  );
}

export async function scrollOf(panel: Locator): Promise<number> {
  return Number(
    await panel.evaluate(`(element) => {
      const holder = (${SCROLLER})(element);
      return holder === null ? 0 : holder.scrollTop;
    }`),
  );
}

export async function scrollRange(panel: Locator): Promise<number> {
  return Number(
    await panel.evaluate(`(element) => {
      const holder = (${SCROLLER})(element);
      return holder === null ? 0 : holder.scrollHeight - holder.clientHeight;
    }`),
  );
}

export async function scrollTo(panel: Locator, top: number): Promise<void> {
  await panel.evaluate(`(element) => {
    const holder = (${SCROLLER})(element);
    if (holder === null) throw new Error('the panel scrolls inside nothing');
    holder.scrollTop = ${String(top)};
  }`);
}

type Reach = {
  readonly covered: boolean;
  readonly hittable: boolean;
  readonly focusable: boolean;
};

export async function expectUnreachable(panel: Locator): Promise<void> {
  const reach = await panel.evaluate<Reach, undefined>(`(element) => {
    const covered = element.closest('[inert], [aria-hidden="true"]') !== null;
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + 10, box.top + Math.min(box.height / 2, 60));
    const control = element.querySelector('button, input, a[href], [tabindex]');
    if (control !== null) control.focus();
    return {
      covered,
      hittable: hit !== null && element.contains(hit),
      focusable: control !== null && document.activeElement === control,
    };
  }`);
  expect(reach, 'a panel that is not selected cannot be read, pressed or focused').toEqual({
    covered: true,
    hittable: false,
    focusable: false,
  });
}
