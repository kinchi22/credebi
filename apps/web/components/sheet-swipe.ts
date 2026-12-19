const LOCK_DISTANCE = 10;

const LOCK_RATIO = 1.5;

const SCREEN_EDGE = 24;

const EDGE_RESISTANCE = 0.25;

const FLICK_DISTANCE = 24;

const FLICK_SPEED = 0.3;

const FLICK_WINDOW_MS = 100;

const SWITCH_FRACTION = 1 / 3;

export type SwipePoint = {
  readonly x: number;
  readonly y: number;
};

export type DragStart = {
  readonly start: SwipePoint;
  readonly screenWidth: number;
  readonly pointerType: string;
};

export function dragMayStart({ start, screenWidth, pointerType }: DragStart): boolean {
  return pointerType === 'touch' && start.x > SCREEN_EDGE && start.x < screenWidth - SCREEN_EDGE;
}

export type Lock = 'pending' | 'horizontal' | 'ignored';

export function lockOf(start: SwipePoint, current: SwipePoint): Lock {
  const across = Math.abs(current.x - start.x);
  const down = Math.abs(current.y - start.y);
  if (Math.hypot(across, down) < LOCK_DISTANCE) {
    return 'pending';
  }
  return across >= LOCK_RATIO * down ? 'horizontal' : 'ignored';
}

export type DragPosition = {
  readonly offset: number;
  readonly neighbour: number | undefined;
};

export type DragInput = {
  readonly raw: number;
  readonly index: number;
  readonly count: number;
  readonly width: number;
};

export function dragPosition({ raw, index, count, width }: DragInput): DragPosition {
  const neighbour = index - Math.sign(raw);
  if (neighbour === index) {
    return { offset: 0, neighbour: undefined };
  }
  if (neighbour < 0 || neighbour >= count) {
    return { offset: raw * EDGE_RESISTANCE, neighbour: undefined };
  }
  return { offset: Math.max(-width, Math.min(width, raw)), neighbour };
}

export type Sample = {
  readonly at: number;
  readonly x: number;
};

const sampleAtOrBefore = (samples: readonly Sample[], at: number): Sample | undefined =>
  samples.findLast((sample) => sample.at <= at);

export function sampled(samples: readonly Sample[], next: Sample): readonly Sample[] {
  const opening = sampleAtOrBefore(samples, next.at - FLICK_WINDOW_MS);
  return [...samples.filter((sample) => sample === opening || sample.at > next.at - FLICK_WINDOW_MS), next];
}

export function velocityOf(samples: readonly Sample[]): number {
  const first = samples[0];
  if (first === undefined) {
    return 0;
  }
  const last = samples.at(-1) ?? first;
  const span = Math.min(FLICK_WINDOW_MS, last.at - first.at);
  if (span <= 0) {
    return 0;
  }
  const opening = sampleAtOrBefore(samples, last.at - FLICK_WINDOW_MS) ?? first;
  return (last.x - opening.x) / span;
}

export type Release = {
  readonly index: number;
  readonly count: number;
  readonly dx: number;
  readonly velocity: number;
  readonly width: number;
};

export function releaseOf({ index, count, dx, velocity, width }: Release): number {
  const target = index - Math.sign(dx);
  const flick = Math.abs(dx) >= FLICK_DISTANCE && Math.abs(velocity) >= FLICK_SPEED;
  const switches = flick ? Math.sign(velocity) === Math.sign(dx) : Math.abs(dx) >= width * SWITCH_FRACTION;
  return switches && target >= 0 && target < count ? target : index;
}

export type SlideSide = 'left' | 'right';

export function slideFrom(previousIndex: number, shownIndex: number): SlideSide | undefined {
  if (previousIndex < 0 || shownIndex < 0 || previousIndex === shownIndex) {
    return undefined;
  }
  return shownIndex > previousIndex ? 'right' : 'left';
}

export type Travel = {
  readonly from: number;
  readonly to: number;
};

const signOf = (side: SlideSide): number => (side === 'right' ? 1 : -1);

export function neighbourAt(side: SlideSide, offset: number, width: number): number {
  return signOf(side) * width + offset;
}

export type SwitchTravel = {
  readonly outgoing: Travel;
  readonly incoming: Travel;
};

export function switchTravel(from: SlideSide, offset: number, width: number): SwitchTravel {
  return {
    outgoing: { from: offset, to: -signOf(from) * width },
    incoming: { from: neighbourAt(from, offset, width), to: 0 },
  };
}

export type ReturnTravel = {
  readonly shown: Travel;
  readonly neighbour: Travel;
};

export function returnTravel(towards: SlideSide, offset: number, width: number): ReturnTravel {
  return {
    shown: { from: offset, to: 0 },
    neighbour: { from: neighbourAt(towards, offset, width), to: neighbourAt(towards, 0, width) },
  };
}

export function settleFrames({ from, to }: Travel): readonly { readonly transform: string }[] {
  const at = (px: number): { readonly transform: string } => ({ transform: `translateX(${String(px)}px)` });
  return [at(from), at(to)];
}

const HEIGHT_EASES_FROM_PX = 1;

export function heightEases(before: number, after: number): boolean {
  return Math.abs(after - before) >= HEIGHT_EASES_FROM_PX;
}
