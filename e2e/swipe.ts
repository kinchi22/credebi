import { type ElementHandle, type Locator } from '@playwright/test';
import { boxOf } from './accounts';

export type Point = { readonly x: number; readonly y: number };

export type PointerKind = 'touch' | 'mouse' | 'pen';

export type Swipe = {
  readonly dx: number;
  readonly dy?: number;
  readonly from?: Point;
  readonly pointer?: PointerKind;
  readonly cancel?: boolean;
  readonly click?: boolean;
  readonly over?: number;
};

export type Hold = Pick<Swipe, 'from' | 'pointer'>;

export type Drag = {
  readonly to: (dx: number, dy?: number, over?: number) => Promise<void>;
  readonly secondFinger: () => Promise<void>;
  readonly release: (options?: { readonly click?: boolean }) => Promise<void>;
  readonly cancel: () => Promise<void>;
};

type Animatable = {
  readonly getAnimations: () => readonly { readonly finished: Promise<unknown> }[];
};

type Dispatcher = { readonly dispatchEvent: (event: unknown) => boolean };

type Phase = 'down' | 'move' | 'up' | 'cancel' | 'click';

type Step = {
  readonly phase: Phase;
  readonly from: Point;
  readonly dx: number;
  readonly dy: number;
  readonly over: number;
  readonly pointerType: PointerKind;
  readonly pointerId: number;
  readonly primary: boolean;
};

export const LEFT = -100;

export const RIGHT = 100;

export const QUICK_MS = 40;

const STEP_MS = 10;

async function startOf(origin: Locator, gesture: Hold): Promise<Point> {
  if (gesture.from !== undefined) return gesture.from;
  await origin.evaluate((element: Animatable) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished.catch(() => undefined))),
  );
  const box = await boxOf(origin, 'the panel a swipe starts on');
  return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 120) };
}

const FIRE = (
  element: Dispatcher,
  { phase, from, dx, dy, over, pointerType, pointerId, primary }: Step,
): Promise<void> => {
  const { PointerEvent, MouseEvent } = globalThis as unknown as {
    readonly PointerEvent: new (type: string, init: Record<string, unknown>) => unknown;
    readonly MouseEvent: new (type: string, init: Record<string, unknown>) => unknown;
  };
  const fire = (type: string, x: number, y: number, buttons: number): boolean =>
    element.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId,
        pointerType,
        isPrimary: primary,
        clientX: x,
        clientY: y,
        button: 0,
        buttons,
      }),
    );
  const pause = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  return (async () => {
    if (phase === 'down') fire('pointerdown', from.x, from.y, 1);
    if (phase === 'move') {
      const count = Math.max(4, Math.round(over / 10));
      for (let step = 1; step <= count; step += 1) {
        if (over > 0) await pause(over / count);
        fire('pointermove', from.x + (dx * step) / count, from.y + (dy * step) / count, 1);
      }
    }
    if (phase === 'up') fire('pointerup', from.x, from.y, 0);
    if (phase === 'cancel') fire('pointercancel', from.x, from.y, 0);
    if (phase === 'click') element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  })();
};

export async function hold(target: Locator, gesture: Hold = {}, origin: Locator = target): Promise<Drag> {
  const start = await startOf(origin, gesture);
  const handle: ElementHandle = await target.elementHandle();
  let at = start;
  const base = { pointerType: gesture.pointer ?? 'touch', pointerId: 7, primary: true, dx: 0, dy: 0, over: 0 } as const;
  const send = (step: Partial<Step> & Pick<Step, 'phase'>): Promise<void> =>
    handle.evaluate(FIRE, { ...base, from: at, ...step });
  await send({ phase: 'down', from: start });
  return {
    to: async (dx, dy = 0, over = STEP_MS) => {
      const next = { x: start.x + dx, y: start.y + dy };
      await send({ phase: 'move', dx: next.x - at.x, dy: next.y - at.y, over });
      at = next;
    },
    secondFinger: () => send({ phase: 'down', from: { x: start.x + 40, y: start.y }, pointerId: 8, primary: false }),
    release: async (options) => {
      await send({ phase: 'up' });
      if (options?.click === true) await send({ phase: 'click' });
    },
    cancel: () => send({ phase: 'cancel' }),
  };
}

export async function swipe(target: Locator, gesture: Swipe, origin: Locator = target): Promise<void> {
  const drag = await hold(target, gesture, origin);
  await drag.to(gesture.dx, gesture.dy ?? 0, gesture.over ?? QUICK_MS);
  if (gesture.cancel === true) await drag.cancel();
  else await drag.release({ click: gesture.click === true });
}

export const tap = (target: Locator, origin: Locator = target): Promise<void> =>
  swipe(target, { dx: 0, click: true, over: 0 }, origin);
