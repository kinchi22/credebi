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
  readonly release: () => Promise<void>;
  readonly cancel: () => Promise<void>;
};

type Animatable = {
  readonly getAnimations: () => readonly {
    readonly finished: Promise<unknown>;
  }[];
};

type Dispatcher = { readonly dispatchEvent: (event: unknown) => boolean };

type Steps = {
  readonly from: Point;
  readonly dx: number;
  readonly dy: number;
  readonly over: number;
  readonly pointerType: string;
  readonly pointerId: number;
  readonly primary: boolean;
  readonly type: string;
  readonly end: string;
  readonly click: boolean;
};

export const LEFT = -100;

export const RIGHT = 100;

export const QUICK_MS = 40;

const FRAME_MS = 10;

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
  { from, dx, dy, over, pointerType, pointerId, primary, type, end, click }: Steps,
): Promise<void> => {
  const { PointerEvent, MouseEvent } = globalThis as unknown as {
    readonly PointerEvent: new (type: string, init: Record<string, unknown>) => unknown;
    readonly MouseEvent: new (type: string, init: Record<string, unknown>) => unknown;
  };
  const fire = (kind: string, x: number, y: number, buttons: number): boolean =>
    element.dispatchEvent(
      new PointerEvent(kind, {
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
    if (type === 'pointerdown') fire('pointerdown', from.x, from.y, 1);
    if (type === 'pointermove') {
      const count = Math.max(4, Math.round(over / 10));
      for (let step = 1; step <= count; step += 1) {
        if (over > 0) await pause(over / count);
        fire('pointermove', from.x + (dx * step) / count, from.y + (dy * step) / count, 1);
      }
    }
    if (type === 'pointerup') fire(end, from.x + dx, from.y + dy, 0);
    if (click) {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }
  })();
};

async function dispatch(handle: ElementHandle, steps: Steps): Promise<void> {
  await handle.evaluate(FIRE, steps);
}

export async function swipe(target: Locator, gesture: Swipe, origin: Locator = target): Promise<void> {
  const from = await startOf(origin, gesture);
  const handle = await target.elementHandle();
  const common = {
    from,
    dx: gesture.dx,
    dy: gesture.dy ?? 0,
    pointerType: gesture.pointer ?? 'touch',
    pointerId: 7,
    primary: true,
    end: gesture.cancel === true ? 'pointercancel' : 'pointerup',
  };
  await dispatch(handle, {
    ...common,
    type: 'pointerdown',
    over: 0,
    click: false,
  });
  await dispatch(handle, {
    ...common,
    type: 'pointermove',
    over: gesture.over ?? QUICK_MS,
    click: false,
  });
  await dispatch(handle, {
    ...common,
    type: 'pointerup',
    over: 0,
    click: gesture.click === true,
  });
}

export async function hold(target: Locator, gesture: Hold = {}, origin: Locator = target): Promise<Drag> {
  const from = await startOf(origin, gesture);
  const handle = await target.elementHandle();
  let at = { dx: 0, dy: 0 };
  const common = {
    from,
    pointerType: gesture.pointer ?? 'touch',
    pointerId: 7,
    primary: true,
    end: 'pointerup',
    click: false,
  };
  await dispatch(handle, { ...common, ...at, type: 'pointerdown', over: 0 });
  return {
    to: async (dx, dy = 0, over = FRAME_MS) => {
      await dispatch(handle, {
        ...common,
        from: { x: from.x + at.dx, y: from.y + at.dy },
        dx: dx - at.dx,
        dy: dy - at.dy,
        type: 'pointermove',
        over,
      });
      at = { dx, dy };
    },
    secondFinger: () =>
      dispatch(handle, {
        ...common,
        from: { x: from.x + 40, y: from.y },
        pointerId: 8,
        primary: false,
        dx: 0,
        dy: 0,
        type: 'pointerdown',
        over: 0,
      }),
    release: () => dispatch(handle, { ...common, ...at, type: 'pointerup', over: 0 }),
    cancel: () =>
      dispatch(handle, {
        ...common,
        ...at,
        end: 'pointercancel',
        type: 'pointerup',
        over: 0,
      }),
  };
}

export const tap = (target: Locator, origin: Locator = target): Promise<void> =>
  swipe(target, { dx: 0, click: true, over: 0 }, origin);
