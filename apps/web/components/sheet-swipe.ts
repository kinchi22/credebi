const SWIPE_MIN_DISTANCE = 48;

const SWIPE_MIN_RATIO = 1.5;

const SWIPE_EDGE = 24;

export type SwipePoint = {
  readonly x: number;
  readonly y: number;
};

export type Swipe = {
  readonly start: SwipePoint;
  readonly end: SwipePoint;
  readonly screenWidth: number;
  readonly pointerType: string;
  readonly tabCount: number;
  readonly shownIndex: number;
};

export function swipeTarget(swipe: Swipe): number | undefined {
  const { start, end, screenWidth, pointerType, tabCount, shownIndex } = swipe;
  const across = Math.abs(end.x - start.x);
  const down = Math.abs(end.y - start.y);
  const switches =
    pointerType === 'touch' &&
    across >= SWIPE_MIN_DISTANCE &&
    across >= SWIPE_MIN_RATIO * down &&
    start.x > SWIPE_EDGE &&
    start.x < screenWidth - SWIPE_EDGE;
  if (!switches) {
    return undefined;
  }
  const target = shownIndex + (end.x < start.x ? 1 : -1);
  return target >= 0 && target < tabCount ? target : undefined;
}

export type SlideSide = 'left' | 'right';

export function slideFrom(previousIndex: number, shownIndex: number): SlideSide | undefined {
  if (previousIndex < 0 || shownIndex < 0 || previousIndex === shownIndex) {
    return undefined;
  }
  return shownIndex > previousIndex ? 'right' : 'left';
}

export type SlideFrame = { readonly transform: string };

export type SlideFrames = {
  readonly incoming: readonly SlideFrame[];
  readonly outgoing: readonly SlideFrame[];
};

const AT_REST: SlideFrame = { transform: 'translateX(0)' };

const offsetBy = (percent: number): SlideFrame => ({ transform: `translateX(${String(percent)}%)` });

export function slideFrames(from: SlideSide): SlideFrames {
  const towards = from === 'right' ? 100 : -100;
  return {
    incoming: [offsetBy(towards), AT_REST],
    outgoing: [AT_REST, offsetBy(-towards)],
  };
}

const HEIGHT_EASES_FROM_PX = 1;

export function heightEases(before: number, after: number): boolean {
  return Math.abs(after - before) >= HEIGHT_EASES_FROM_PX;
}
