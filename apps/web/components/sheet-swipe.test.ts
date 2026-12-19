import { describe, expect, it } from 'vitest';
import {
  dragMayStart,
  dragPosition,
  heightEases,
  lockOf,
  releaseOf,
  settleFrames,
  slideFrom,
  velocityOf,
  type Release,
} from './sheet-swipe';

const touchAt = (startX: number, pointerType = 'touch'): Parameters<typeof dragMayStart>[0] => ({
  start: { x: startX, y: 300 },
  screenWidth: 400,
  pointerType,
});

describe('dragMayStart', () => {
  it('accepts a touch well inside the screen', () => {
    expect(dragMayStart(touchAt(200))).toBe(true);
  });

  it('ignores a start 24px from either edge and accepts one 25px from it', () => {
    expect(dragMayStart(touchAt(24))).toBe(false);
    expect(dragMayStart(touchAt(25))).toBe(true);
    expect(dragMayStart(touchAt(376))).toBe(false);
    expect(dragMayStart(touchAt(375))).toBe(true);
  });

  it('ignores a mouse and a pen', () => {
    expect(dragMayStart(touchAt(200, 'mouse'))).toBe(false);
    expect(dragMayStart(touchAt(200, 'pen'))).toBe(false);
  });
});

describe('lockOf', () => {
  const from = { x: 100, y: 100 };

  it('waits until the gesture has moved 10px', () => {
    expect(lockOf(from, { x: 109, y: 100 })).toBe('pending');
    expect(lockOf(from, { x: 110, y: 100 })).toBe('horizontal');
    expect(lockOf(from, { x: 91, y: 100 })).toBe('pending');
    expect(lockOf(from, { x: 90, y: 100 })).toBe('horizontal');
  });

  it('counts the distance moved in any direction', () => {
    expect(lockOf(from, { x: 106, y: 108 })).toBe('ignored');
    expect(lockOf(from, { x: 105, y: 108 })).toBe('pending');
    expect(lockOf(from, { x: 100, y: 110 })).toBe('ignored');
    expect(lockOf(from, { x: 100, y: 109 })).toBe('pending');
  });

  it('locks as horizontal at exactly 1.5 times as far across as down and ignores less', () => {
    expect(lockOf(from, { x: 118, y: 112 })).toBe('horizontal');
    expect(lockOf(from, { x: 117, y: 112 })).toBe('ignored');
    expect(lockOf(from, { x: 82, y: 88 })).toBe('horizontal');
    expect(lockOf(from, { x: 118, y: 88 })).toBe('horizontal');
  });

  it('allows a sixteenth of a pixel of rounding in the distance and in the ratio, and no more', () => {
    expect(lockOf(from, { x: 109.9375, y: 100 })).toBe('horizontal');
    expect(lockOf(from, { x: 109.9374, y: 100 })).toBe('pending');
    expect(lockOf(from, { x: 117.9375, y: 112 })).toBe('horizontal');
    expect(lockOf(from, { x: 117.9374, y: 112 })).toBe('ignored');
  });

  it('measures the ratio despite the rounding of a fractional position', () => {
    expect(lockOf({ x: 195.1, y: 300.7 }, { x: 195.1 - 18, y: 300.7 + 12 })).toBe('horizontal');
    expect(lockOf({ x: 195.1, y: 300.7 }, { x: 195.1 - 10, y: 300.7 })).toBe('horizontal');
  });
});

describe('dragPosition', () => {
  const at = (raw: number, index = 1, count = 3): ReturnType<typeof dragPosition> =>
    dragPosition({ raw, index, count, width: 300 });

  it('moves one for one with the finger and shows the next tab beside it when dragging left', () => {
    expect(at(-120)).toEqual({ offset: -120, neighbour: 2 });
  });

  it('moves one for one and shows the previous tab beside it when dragging right', () => {
    expect(at(120)).toEqual({ offset: 120, neighbour: 0 });
  });

  it('shows no neighbour while the finger has not moved from where the gesture locked', () => {
    expect(at(0)).toEqual({ offset: 0, neighbour: undefined });
  });

  it('stops at the panel area width however far the finger goes', () => {
    expect(at(-300)).toEqual({ offset: -300, neighbour: 2 });
    expect(at(-450)).toEqual({ offset: -300, neighbour: 2 });
    expect(at(300)).toEqual({ offset: 300, neighbour: 0 });
    expect(at(450)).toEqual({ offset: 300, neighbour: 0 });
  });

  it('gives a quarter as far as the finger past the first tab and shows no other panel', () => {
    expect(at(100, 0)).toEqual({ offset: 25, neighbour: undefined });
    expect(at(-100, 0)).toEqual({ offset: -100, neighbour: 1 });
  });

  it('gives a quarter as far as the finger past the last tab and shows no other panel', () => {
    expect(at(-100, 2)).toEqual({ offset: -25, neighbour: undefined });
    expect(at(100, 2)).toEqual({ offset: 100, neighbour: 1 });
  });

  it('does not wrap around from a single tab', () => {
    expect(at(-80, 0, 1)).toEqual({ offset: -20, neighbour: undefined });
    expect(at(80, 0, 1)).toEqual({ offset: 20, neighbour: undefined });
  });
});

describe('velocityOf', () => {
  it('is zero with no sample, with one, and when the finger came to rest in the last 100ms', () => {
    expect(velocityOf([])).toBe(0);
    expect(velocityOf([{ at: 10, x: 5 }])).toBe(0);
    expect(
      velocityOf([
        { at: 0, x: 0 },
        { at: 500, x: 90 },
        { at: 700, x: 90 },
      ]),
    ).toBe(0);
  });

  it('is the distance over the time since the oldest sample within the last 100ms, signed', () => {
    expect(
      velocityOf([
        { at: 0, x: 0 },
        { at: 900, x: 100 },
        { at: 950, x: 80 },
        { at: 1000, x: 50 },
      ]),
    ).toBeCloseTo(-0.5);
    expect(
      velocityOf([
        { at: 900, x: 10 },
        { at: 1000, x: 40 },
      ]),
    ).toBeCloseTo(0.3);
  });

  it('counts a sample exactly 100ms old and ignores one older', () => {
    expect(
      velocityOf([
        { at: 899, x: 0 },
        { at: 900, x: 30 },
        { at: 1000, x: 60 },
      ]),
    ).toBeCloseTo(0.3);
  });
});

describe('releaseOf', () => {
  const release = (over: Partial<Release>): number =>
    releaseOf({ index: 1, count: 3, dx: -100, velocity: 0, width: 300, ...over });

  it('switches to the next tab at exactly a third of the width and returns short of it', () => {
    expect(release({ dx: -100 })).toBe(2);
    expect(release({ dx: -99.9 })).toBe(1);
  });

  it('switches to the previous tab at exactly a third of the width the other way', () => {
    expect(release({ dx: 100 })).toBe(0);
    expect(release({ dx: 99.9 })).toBe(1);
  });

  it('switches on a flick of 24px at 0.3px/ms towards the tab, and not on one short of either', () => {
    expect(release({ dx: -24, velocity: -0.3 })).toBe(2);
    expect(release({ dx: -23.9, velocity: -0.3 })).toBe(1);
    expect(release({ dx: -24, velocity: -0.29 })).toBe(1);
    expect(release({ dx: 24, velocity: 0.3 })).toBe(0);
    expect(release({ dx: 23.9, velocity: 0.3 })).toBe(1);
    expect(release({ dx: 24, velocity: 0.29 })).toBe(1);
  });

  it('returns on a flick of that speed the other way, whatever the distance', () => {
    expect(release({ dx: -200, velocity: 0.3 })).toBe(1);
    expect(release({ dx: -290, velocity: 1 })).toBe(1);
    expect(release({ dx: 200, velocity: -0.3 })).toBe(1);
  });

  it('judges a drag a flick has not decided by its distance when the flick is too short', () => {
    expect(release({ dx: -20, velocity: -2 })).toBe(1);
    expect(release({ dx: -150, velocity: -0.1 })).toBe(2);
    expect(release({ dx: -150, velocity: 0.1 })).toBe(2);
  });

  it('returns past either end', () => {
    expect(release({ index: 2, dx: -200 })).toBe(2);
    expect(release({ index: 2, dx: -30, velocity: -1 })).toBe(2);
    expect(release({ index: 0, dx: 200 })).toBe(0);
    expect(release({ index: 0, dx: 30, velocity: 1 })).toBe(0);
  });

  it('moves one tab among several', () => {
    expect(release({ index: 1, count: 4, dx: -200 })).toBe(2);
    expect(release({ index: 2, count: 4, dx: 200 })).toBe(1);
    expect(release({ index: 3, count: 4, dx: -200 })).toBe(3);
  });
});

describe('slideFrom', () => {
  it('slides in from the right to a later tab', () => {
    expect(slideFrom(0, 3)).toBe('right');
  });

  it('slides in from the left to an earlier tab', () => {
    expect(slideFrom(2, 1)).toBe('left');
  });

  it('does not slide when the tab is unchanged', () => {
    expect(slideFrom(1, 1)).toBeUndefined();
  });

  it('does not slide from a tab that was not shown', () => {
    expect(slideFrom(-1, 1)).toBeUndefined();
  });

  it('slides in from the left to the first tab', () => {
    expect(slideFrom(1, 0)).toBe('left');
  });

  it('does not slide to a tab that is not shown', () => {
    expect(slideFrom(1, -1)).toBeUndefined();
  });
});

describe('settleFrames', () => {
  it('runs a panel from where it was left to where it rests', () => {
    expect(settleFrames(-120, 0)).toEqual([{ transform: 'translateX(-120px)' }, { transform: 'translateX(0px)' }]);
    expect(settleFrames(180, -300)).toEqual([{ transform: 'translateX(180px)' }, { transform: 'translateX(-300px)' }]);
  });
});

describe('heightEases', () => {
  it('eases when the heights differ by a pixel or more', () => {
    expect(heightEases(100, 101)).toBe(true);
    expect(heightEases(101, 100)).toBe(true);
  });

  it('does not ease when the heights agree to less than a pixel', () => {
    expect(heightEases(100, 100.5)).toBe(false);
    expect(heightEases(100.5, 100)).toBe(false);
    expect(heightEases(100, 100)).toBe(false);
  });
});
