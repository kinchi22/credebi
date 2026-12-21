import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type SensorProps } from '@dnd-kit/core';
import { RowStepSensor, type RowStepOptions } from './entry-template-sensor';

type Listener = (event: never) => void;

type Row = {
  readonly getBoundingClientRect: () => { top: number; height: number };
  readonly scrollIntoView: ReturnType<typeof vi.fn>;
  parentElement: { children: Row[] } | null;
};

const row = (top: number, height = 40): Row => ({
  getBoundingClientRect: () => ({ top, height }),
  scrollIntoView: vi.fn(),
  parentElement: null,
});

const key = (code: string, repeat = false): KeyboardEvent & { prevented: boolean } => {
  const event = { code, repeat, prevented: false, preventDefault: () => (event.prevented = true) };
  return event as unknown as KeyboardEvent & { prevented: boolean };
};

let listeners: Map<string, Listener[]>;
let added: string[];
let frames: (() => void)[];

beforeEach(() => {
  listeners = new Map();
  added = [];
  frames = [];
  vi.stubGlobal('document', {
    addEventListener: (name: string, listener: Listener) => {
      added.push(name);
      listeners.set(name, [...(listeners.get(name) ?? []), listener]);
    },
    removeEventListener: (name: string, listener: Listener) => {
      listeners.set(
        name,
        (listeners.get(name) ?? []).filter((held) => held !== listener),
      );
    },
  });
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) => frames.push(frame));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const heldListeners = (): string[] =>
  [...listeners.entries()].filter(([, held]) => held.length > 0).map(([name]) => name);

const inner = { grip: true };

function setup({ ready = true, start = 0, orphan = false }: { ready?: boolean; start?: number; orphan?: boolean } = {}) {
  const rows = [row(0, 40), row(40, 20), row(60, 60), row(120, 40)];
  if (!orphan) for (const each of rows) each.parentElement = { children: rows };
  const calls = {
    start: vi.fn(),
    move: vi.fn(),
    end: vi.fn(),
    cancel: vi.fn(),
    step: vi.fn(),
    detach: undefined as undefined | (() => void),
  };
  const context = { current: { active: ready ? {} : null, scrollAdjustedTranslate: ready ? {} : null } };
  const activation = key('Space');
  const activator = { contains: (target: unknown) => target === inner || target === activator };
  const options: RowStepOptions = {
    onStep: calls.step,
    onAttach: (detach) => {
      calls.detach = detach;
    },
  };
  const sensor = new RowStepSensor({
    active: 'a',
    activeNode: { node: { current: rows[start] }, activatorNode: { current: activator } },
    event: activation,
    context,
    options,
    onStart: calls.start,
    onMove: calls.move,
    onEnd: calls.end,
    onCancel: calls.cancel,
    onAbort: vi.fn(),
    onPending: vi.fn(),
  } as unknown as SensorProps<RowStepOptions>);
  const fire = (name: string, event: unknown): void => {
    for (const listener of [...(listeners.get(name) ?? [])]) listener(event as never);
  };
  const press = (code: string, repeat = false) => {
    const event = key(code, repeat);
    fire('keydown', event);
    return event;
  };
  return { sensor, rows, calls, context, activation, press, fire, activator };
}

describe('RowStepSensor', () => {
  it('starts at once, listens for keys and hands out a way to stop listening', () => {
    const { calls } = setup();

    expect(calls.start).toHaveBeenCalledWith({ x: 0, y: 0 });
    expect(added).toEqual(['keydown', 'focusin', 'pointerdown', 'visibilitychange']);
    expect(heldListeners()).toEqual(['keydown', 'focusin', 'pointerdown', 'visibilitychange']);
    expect(calls.detach).toBeTypeOf('function');
  });

  it('does not take the key that picked the row up as one of its own', () => {
    const { activation } = setup();

    for (const listener of listeners.get('keydown') ?? []) listener(activation as never);

    expect(activation.prevented).toBe(false);
  });

  it('moves the copy by the distance between row centres and reports the row it is over, one row per arrow', () => {
    const { calls, rows, press } = setup();

    const down = press('ArrowDown');
    press('ArrowDown');
    press('ArrowUp');

    expect(down.prevented).toBe(true);
    expect(calls.step.mock.calls).toEqual([[1], [2], [1]]);
    expect(calls.move.mock.calls).toEqual([[{ x: 0, y: 30 }], [{ x: 0, y: 70 }], [{ x: 0, y: 30 }]]);
    expect(rows[1]?.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' });
  });

  it('measures from the row it started on', () => {
    const { calls, press } = setup({ start: 2 });

    press('ArrowUp');

    expect(calls.move).toHaveBeenCalledWith({ x: 0, y: -40 });
  });

  it('counts arrows pressed at once, before the drag has settled', () => {
    const { calls, press } = setup({ ready: false });

    press('ArrowDown');
    press('ArrowDown');
    press('ArrowDown');

    expect(calls.step.mock.calls).toEqual([[1], [2], [3]]);
    expect(calls.move).toHaveBeenLastCalledWith({ x: 0, y: 120 });
  });

  it('stops at the first and the last row', () => {
    const { calls, press } = setup();

    press('ArrowUp');
    for (let n = 0; n < 6; n++) press('ArrowDown');

    expect(calls.step.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('ignores keys it has no use for and lets them through', () => {
    const { calls, press } = setup();

    const other = press('KeyA');

    expect(other.prevented).toBe(false);
    expect(calls.move).not.toHaveBeenCalled();
    expect(calls.end).not.toHaveBeenCalled();
    expect(calls.cancel).not.toHaveBeenCalled();
  });

  it.each(['Space', 'Enter'])('drops on %s, swallowing the key, and listens no more', (code) => {
    const { calls, press } = setup();

    const dropped = press(code);

    expect(dropped.prevented).toBe(true);
    expect(calls.end).toHaveBeenCalledTimes(1);
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(heldListeners()).toEqual([]);
  });

  it('leaves Tab to move focus, which puts the row back', () => {
    const { calls, press } = setup();

    const tabbed = press('Tab');

    expect(tabbed.prevented).toBe(false);
    expect(calls.end).not.toHaveBeenCalled();
    expect(calls.cancel).not.toHaveBeenCalled();
  });

  it('ignores the repeats of a held Space or Enter, swallowing them', () => {
    const { calls, press } = setup();

    const repeated = press('Space', true);

    expect(repeated.prevented).toBe(true);
    expect(calls.end).not.toHaveBeenCalled();
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(heldListeners()).toContain('keydown');
  });

  it('keeps stepping while an arrow is held', () => {
    const { calls, press } = setup();

    press('ArrowDown', true);
    press('ArrowDown', true);

    expect(calls.step.mock.calls).toEqual([[1], [2]]);
  });

  it('puts the row back when focus moves off the grip, and listens to nothing after', () => {
    const { calls, fire } = setup();

    fire('focusin', { target: {} });

    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(calls.end).not.toHaveBeenCalled();
    expect(heldListeners()).toEqual([]);
  });

  it('keeps the row when focus comes to the grip itself', () => {
    const { calls, fire, activator } = setup();

    fire('focusin', { target: activator });

    expect(calls.cancel).not.toHaveBeenCalled();
    expect(heldListeners()).toHaveLength(4);
  });

  it('puts the row back when a pointer presses anywhere but the grip, and listens to nothing after', () => {
    const { calls, fire } = setup();

    fire('pointerdown', { target: {} });

    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(heldListeners()).toEqual([]);
  });

  it('keeps the row when a pointer presses the grip or something in it', () => {
    const { calls, fire } = setup();

    fire('pointerdown', { target: inner });

    expect(calls.cancel).not.toHaveBeenCalled();
  });

  it('puts the row back when the tab is switched, and listens to nothing after', () => {
    const { calls, fire } = setup();

    fire('visibilitychange', {});

    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(heldListeners()).toEqual([]);
  });

  it('puts back on Escape, swallowing it', () => {
    const { calls, press } = setup();

    const escaped = press('Escape');

    expect(escaped.prevented).toBe(true);
    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(calls.end).not.toHaveBeenCalled();
    expect(heldListeners()).toEqual([]);
  });

  it('leaves the next key alone once it has finished', () => {
    const { calls, press } = setup();
    press('Space');

    const next = press('Space');

    expect(next.prevented).toBe(false);
    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it('waits for the drag to settle before it drops, and drops once it has', () => {
    const { calls, context, press } = setup({ ready: false });

    press('ArrowDown');
    press('Space');
    expect(calls.end).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);

    context.current.active = {};
    context.current.scrollAdjustedTranslate = {};
    frames.shift()?.();

    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it('waits while the translate is settled and no drag is active', () => {
    const { calls, context, press } = setup({ ready: false });
    context.current.scrollAdjustedTranslate = {};
    press('Space');

    frames.shift()?.();

    expect(calls.end).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
  });

  it('waits while only one of the two is settled', () => {
    const { calls, context, press } = setup({ ready: false });
    context.current.active = {};
    press('Space');

    frames.shift()?.();

    expect(calls.end).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
  });

  it('gives up waiting after 120 frames and finishes anyway', () => {
    const { calls, press } = setup({ ready: false });
    press('Escape');

    for (let n = 0; n < 119; n++) frames.shift()?.();
    expect(calls.cancel).not.toHaveBeenCalled();
    frames.shift()?.();

    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
  });

  it('leaves the page to scroll itself', () => {
    expect(setup().sensor.autoScrollEnabled).toBe(false);
  });

  it('has nothing to step through when the row has no list around it', () => {
    const { calls, press } = setup({ orphan: true });

    press('ArrowDown');
    press('ArrowUp');

    expect(calls.step).not.toHaveBeenCalled();
    expect(calls.move).not.toHaveBeenCalled();
  });

  it('stops listening when it is told to, so that no key is swallowed afterwards', () => {
    const { calls, press } = setup();

    calls.detach?.();

    expect(heldListeners()).toEqual([]);
    expect(press('Space').prevented).toBe(false);
    expect(calls.end).not.toHaveBeenCalled();
  });

  it('drops nothing when it is told to stop while it waits for the drag to settle', () => {
    const { calls, context, press } = setup({ ready: false });
    press('Space');

    calls.detach?.();
    context.current.active = {};
    context.current.scrollAdjustedTranslate = {};
    frames.shift()?.();

    expect(calls.end).not.toHaveBeenCalled();
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(frames).toHaveLength(0);
  });
});

describe('RowStepSensor activation', () => {
  const [activator] = RowStepSensor.activators;
  const activate = (code: string, target: unknown, on: unknown = target, repeat = false) => {
    const event = { nativeEvent: { code, repeat }, target, prevented: false, preventDefault: () => (event.prevented = true) };
    const taken = activator?.handler(event, {} as RowStepOptions, { active: { activatorNode: { current: on } } } as never);
    return { taken, prevented: event.prevented };
  };

  it('is taken by Space and Enter on the grip, swallowing the key', () => {
    const grip = {};

    expect(activate('Space', grip)).toEqual({ taken: true, prevented: true });
    expect(activate('Enter', grip)).toEqual({ taken: true, prevented: true });
  });

  it('is not taken by other keys, or by a key pressed elsewhere than on the grip', () => {
    expect(activate('ArrowDown', {})).toEqual({ taken: false, prevented: false });
    expect(activate('Space', {}, {})).toEqual({ taken: false, prevented: false });
  });

  it('is not taken by the repeats of a held key', () => {
    expect(activate('Space', {}, undefined, true)).toEqual({ taken: false, prevented: false });
  });

  it('is taken when no grip is known', () => {
    expect(activate('Space', {}, null).taken).toBe(true);
  });
});
