import { describe, expect, it } from 'vitest';
import { heightEases, slideFrames, slideFrom, swipeTarget, type Swipe } from './sheet-swipe';

const swipe = (over: {
  readonly dx?: number;
  readonly dy?: number;
  readonly startX?: number;
  readonly pointerType?: string;
  readonly shownIndex?: number;
  readonly tabCount?: number;
}): Swipe => {
  const startX = over.startX ?? 200;
  return {
    start: { x: startX, y: 300 },
    end: { x: startX + (over.dx ?? -100), y: 300 + (over.dy ?? 0) },
    screenWidth: 400,
    pointerType: over.pointerType ?? 'touch',
    tabCount: over.tabCount ?? 2,
    shownIndex: over.shownIndex ?? 0,
  };
};

describe('swipeTarget', () => {
  it('shows the next tab after a swipe to the left', () => {
    expect(swipeTarget(swipe({ dx: -100, shownIndex: 0 }))).toBe(1);
  });

  it('shows the previous tab after a swipe to the right', () => {
    expect(swipeTarget(swipe({ dx: 100, shownIndex: 1 }))).toBe(0);
  });

  it('moves one tab among several', () => {
    expect(swipeTarget(swipe({ dx: -100, shownIndex: 1, tabCount: 4 }))).toBe(2);
    expect(swipeTarget(swipe({ dx: 100, shownIndex: 2, tabCount: 4 }))).toBe(1);
  });

  it('switches at exactly 48px and not at 47px', () => {
    expect(swipeTarget(swipe({ dx: -48 }))).toBe(1);
    expect(swipeTarget(swipe({ dx: -47 }))).toBeUndefined();
    expect(swipeTarget(swipe({ dx: 48, shownIndex: 1 }))).toBe(0);
    expect(swipeTarget(swipe({ dx: 47, shownIndex: 1 }))).toBeUndefined();
  });

  it('switches at exactly 1.5 times as far across as down and not below', () => {
    expect(swipeTarget(swipe({ dx: -90, dy: 60 }))).toBe(1);
    expect(swipeTarget(swipe({ dx: -89, dy: 60 }))).toBeUndefined();
    expect(swipeTarget(swipe({ dx: -90, dy: -60 }))).toBe(1);
  });

  it('ignores a start 24px from either edge and accepts one 25px from it', () => {
    expect(swipeTarget(swipe({ startX: 24, dx: 100, shownIndex: 1 }))).toBeUndefined();
    expect(swipeTarget(swipe({ startX: 25, dx: 100, shownIndex: 1 }))).toBe(0);
    expect(swipeTarget(swipe({ startX: 376, dx: -100 }))).toBeUndefined();
    expect(swipeTarget(swipe({ startX: 375, dx: -100 }))).toBe(1);
  });

  it('ignores a mouse and a pen', () => {
    expect(swipeTarget(swipe({ pointerType: 'mouse' }))).toBeUndefined();
    expect(swipeTarget(swipe({ pointerType: 'pen' }))).toBeUndefined();
  });

  it('does nothing past either end', () => {
    expect(swipeTarget(swipe({ dx: -100, shownIndex: 1 }))).toBeUndefined();
    expect(swipeTarget(swipe({ dx: 100, shownIndex: 0 }))).toBeUndefined();
    expect(swipeTarget(swipe({ dx: -100, shownIndex: 3, tabCount: 4 }))).toBeUndefined();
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

describe('slideFrames', () => {
  it('brings the incoming panel in from the right and sends the outgoing one off to the left', () => {
    expect(slideFrames('right')).toEqual({
      incoming: [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }],
      outgoing: [{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }],
    });
  });

  it('brings the incoming panel in from the left and sends the outgoing one off to the right', () => {
    expect(slideFrames('left')).toEqual({
      incoming: [{ transform: 'translateX(-100%)' }, { transform: 'translateX(0)' }],
      outgoing: [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }],
    });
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
