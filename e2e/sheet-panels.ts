import { expect, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { SLIDING } from './animations';
import { tabOf } from './tabs';

export const SETTLE_MS = 200;

export const LOCK_MOVE_PX = 10;

export const EDGE_RESISTANCE = 0.25;

export const SLOW_PX_PER_MS = 0.2;

export const ANY_PANEL = '[role="tabpanel"]';

export type Tracked = Readonly<Record<string, readonly number[]>>;

const AREA = `(element) => {
  let holder = element;
  while (holder !== null && getComputedStyle(holder).touchAction !== 'pan-y') holder = holder.parentElement;
  return holder;
}`;

const AT_HALF_SLIDE = `(() => {
  const sliding = ${SLIDING};
  const easing = (animation) => {
    const target = animation.effect && animation.effect.target;
    return target instanceof Element && getComputedStyle(target).touchAction === 'pan-y' &&
      animation.effect.getKeyframes().some((keyframe) => 'height' in keyframe);
  };
  const seen = new WeakSet();
  return (read) => {
    const started = document.getAnimations()
      .filter((animation) => !seen.has(animation) && (sliding(animation) || easing(animation)));
    if (started.length === 0) return false;
    const times = started.map((animation) => animation.currentTime);
    for (const animation of started) {
      seen.add(animation);
      animation.currentTime = animation.effect.getComputedTiming().duration / 2;
    }
    read();
    started.forEach((animation, index) => {
      animation.currentTime = times[index];
    });
    return true;
  };
})()`;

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

export async function trackLefts(page: Page, ids: readonly string[], ms: number): Promise<Tracked> {
  return page.evaluate<Tracked>(`new Promise((resolve) => {
    const wanted = ${JSON.stringify(ids)};
    const lefts = {};
    for (const id of wanted) lefts[id] = [];
    const begin = performance.now();
    const atHalfSlide = ${AT_HALF_SLIDE};
    const read = () => {
      for (const id of wanted) {
        const element = id.startsWith('[')
          ? [...document.querySelectorAll(id)].find((each) => each.checkVisibility({ visibilityProperty: true })) ?? null
          : document.getElementById(id);
        const visible = element !== null && element.getClientRects().length > 0;
        lefts[id].push(visible ? element.getBoundingClientRect().left : Number.NaN);
      }
    };
    const look = () => {
      read();
      const halved = atHalfSlide(read);
      if (halved || performance.now() - begin < ${String(ms)}) requestAnimationFrame(look);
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
    const atHalfSlide = ${AT_HALF_SLIDE};
    const read = () => {
      const holder = area(document.getElementById(${JSON.stringify(id)}));
      if (holder !== null) heights.push(holder.getBoundingClientRect().height);
    };
    const look = () => {
      read();
      const halved = atHalfSlide(read);
      if (halved || performance.now() - begin < ${String(ms)}) requestAnimationFrame(look);
      else resolve(heights);
    };
    look();
  })`);
}

type Rect = { readonly left: number; readonly right: number; readonly height: number; readonly top: number };

type Node = {
  readonly parentElement: Node | null;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  scrollTop: number;
  readonly getBoundingClientRect: () => Rect;
  readonly checkVisibility: (options: { readonly visibilityProperty: boolean }) => boolean;
  readonly closest: (selector: string) => Node | null;
  readonly querySelector: (selector: string) => (Node & { readonly focus: () => void }) | null;
  readonly querySelectorAll: (selector: string) => readonly Node[];
  readonly contains: (other: Node | null) => boolean;
};

type Question = 'areaHeight' | 'scrollTop' | 'scrollRange' | 'shown' | 'exposed' | 'reach';

type Inspection = {
  readonly question: Question;
  readonly top?: number;
};

export type Reach = { readonly covered: boolean; readonly hittable: boolean; readonly focusable: boolean };

const INSPECT = (element: Node, { question, top }: Inspection): number | Reach => {
  const globals = globalThis as unknown as {
    readonly document: {
      readonly elementFromPoint: (x: number, y: number) => Node | null;
      readonly activeElement: Node | null;
    };
    readonly getComputedStyle: (node: Node) => { readonly touchAction: string; readonly overflowY: string };
  };
  const upFrom = (node: Node, reached: (found: Node) => boolean): Node | null => {
    let holder: Node | null = node;
    while (holder !== null && !reached(holder)) holder = holder.parentElement;
    return holder;
  };
  const areaOf = (node: Node): Node | null =>
    upFrom(node, (found) => globals.getComputedStyle(found).touchAction === 'pan-y');
  const scrollerOf = (node: Node): Node | null =>
    upFrom(
      node,
      (found) =>
        ['auto', 'scroll'].includes(globals.getComputedStyle(found).overflowY) &&
        found.scrollHeight > found.clientHeight,
    );
  const inArea = (panel: Node): boolean => {
    const area = areaOf(panel);
    if (area === null || !panel.checkVisibility({ visibilityProperty: true })) return false;
    const box = panel.getBoundingClientRect();
    const frame = area.getBoundingClientRect();
    return Math.min(box.right, frame.right) - Math.max(box.left, frame.left) > 1;
  };
  const inert = (panel: Node): boolean => panel.closest('[inert], [aria-hidden="true"]') !== null;
  if (question === 'areaHeight') {
    const area = areaOf(element);
    if (area === null) throw new Error('the panel sits in no area that pans vertically only');
    return area.getBoundingClientRect().height;
  }
  if (question === 'scrollTop' || question === 'scrollRange') {
    const scroller = scrollerOf(element);
    if (scroller === null) return 0;
    if (top !== undefined) scroller.scrollTop = top;
    return question === 'scrollTop' ? scroller.scrollTop : scroller.scrollHeight - scroller.clientHeight;
  }
  if (question === 'shown' || question === 'exposed') {
    const panels = Array.from(element.querySelectorAll('[role="tabpanel"]')).filter(inArea);
    return (question === 'shown' ? panels : panels.filter((panel) => !inert(panel))).length;
  }
  const box = element.getBoundingClientRect();
  const hit = globals.document.elementFromPoint(box.left + 10, box.top + Math.min(box.height / 2, 60));
  const control = element.querySelector('button, input, a[href], [tabindex]');
  if (control !== null) control.focus();
  return {
    covered: inert(element),
    hittable: hit !== null && element.contains(hit),
    focusable: control !== null && globals.document.activeElement === control,
  };
};

const ask = (target: Locator, inspection: Inspection): Promise<number | Reach> => target.evaluate(INSPECT, inspection);

export async function panelsShown(root: Locator): Promise<number> {
  return Number(await ask(root, { question: 'shown' }));
}

export async function panelsExposed(root: Locator): Promise<number> {
  return Number(await ask(root, { question: 'exposed' }));
}

export async function areaHeight(panel: Locator): Promise<number> {
  return Number(await ask(panel, { question: 'areaHeight' }));
}

export async function scrollOf(panel: Locator): Promise<number> {
  return Number(await ask(panel, { question: 'scrollTop' }));
}

export async function scrollRange(panel: Locator): Promise<number> {
  return Number(await ask(panel, { question: 'scrollRange' }));
}

export async function scrollTo(panel: Locator, top: number): Promise<void> {
  await ask(panel, { question: 'scrollTop', top });
}

export async function expectUnreachable(panel: Locator): Promise<void> {
  const reach = await ask(panel, { question: 'reach' });
  expect(reach, 'a panel that is not selected cannot be read, pressed or focused').toEqual({
    covered: true,
    hittable: false,
    focusable: false,
  });
}
