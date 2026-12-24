import { type BudgetFigures } from '@repo/core/budget';
import { typeScale } from '@repo/ui/tokens';

export const FIGURE_GAP = 6;

export const MARK_WIDTH = 2;

const MONOSPACE_ADVANCE = 0.6;

export const figureWidth = (text: string): number => text.length * typeScale['figure-sm'].fontSize * MONOSPACE_ADVANCE;

export const WIDE_COLUMN = 320;

const WIDEST_COLUMN = 100_000;

export type Bar = {
  readonly budget: number;
  readonly within: number;
  readonly over: number;
  readonly end: number;
};

export type BarKind = 'revenue' | 'expense' | 'net';

export type BarScale = { readonly kind: BarKind; readonly scale: number };

export function drawsBar(kind: BarKind, { budget }: BudgetFigures): boolean {
  return kind !== 'net' || budget > 0;
}

export function scaleOf(rows: readonly BudgetFigures[]): number {
  return Math.max(0, ...rows.flatMap(({ budget, actual }) => [budget, actual]));
}

export function barOf({ budget, actual }: BudgetFigures, scale: number): Bar {
  const shareOf = (amount: number): number => (scale === 0 ? 0 : Math.max(0, amount) / scale);
  return {
    budget: shareOf(budget),
    within: shareOf(Math.min(budget, actual)),
    over: shareOf(actual - budget),
    end: shareOf(actual),
  };
}

export type FigureRoom = {
  readonly width: number;
  readonly figure: number;
  readonly end: number;
  readonly mark: number | undefined;
};

export type FigurePlace = { readonly from: 'start' | 'end' | 'mark'; readonly offset: number };

export function leftOf({ from, offset }: FigurePlace, end: number, mark: number | undefined): number {
  const anchors = { start: 0, end, mark: mark ?? 0 };
  return anchors[from] + offset;
}

const pastMark: FigurePlace = { from: 'mark', offset: FIGURE_GAP };

const beforeMark = (figure: number): FigurePlace => ({ from: 'mark', offset: -FIGURE_GAP - figure });

const sideOfMark = (place: FigurePlace, { figure, end, mark }: FigureRoom): 'before' | 'after' | 'either' | undefined => {
  if (mark === undefined) {
    return 'either';
  }
  const left = leftOf(place, end, mark);
  if (mark - MARK_WIDTH / 2 >= left + figure) {
    return 'before';
  }
  return mark + MARK_WIDTH / 2 <= left ? 'after' : undefined;
};

const fits = (place: FigurePlace, room: FigureRoom): boolean => {
  const left = leftOf(place, room.end, room.mark);
  return sideOfMark(place, room) !== undefined && left >= 0 && left + room.figure <= room.width;
};

function candidates({ figure, end, mark }: FigureRoom): readonly FigurePlace[] {
  const inside: FigurePlace = { from: 'end', offset: -FIGURE_GAP - figure };
  return [
    ...(leftOf(inside, end, mark) >= FIGURE_GAP ? [inside] : []),
    { from: 'end', offset: FIGURE_GAP },
    mark !== undefined && mark > end ? pastMark : beforeMark(figure),
    { from: 'start', offset: FIGURE_GAP },
    { from: 'start', offset: 0 },
    pastMark,
    { from: 'mark', offset: MARK_WIDTH / 2 },
  ];
}

export function placeFigure(room: FigureRoom): FigurePlace {
  return candidates(room).find((place) => fits(place, room)) ?? { from: 'start', offset: 0 };
}

export type ColumnRange = 'narrow' | 'wide';

export type FigureShares = {
  readonly figure: number;
  readonly end: number;
  readonly mark: number | undefined;
};

export function placeUnmeasured({ figure, end, mark }: FigureShares, range: ColumnRange): FigurePlace {
  const roomAt = (width: number): FigureRoom => ({
    width,
    figure,
    end: end * width,
    mark: mark === undefined ? undefined : mark * width,
  });
  const share = mark ?? 0;
  const narrowestHolding = Math.max(figure, (figure + MARK_WIDTH / 2) / Math.max(share, 1 - share));
  const [from, to] = range === 'narrow' ? [narrowestHolding, WIDE_COLUMN] : [WIDE_COLUMN, WIDEST_COLUMN];
  const [narrowest, widest] = [roomAt(from), roomAt(to)];
  const steady = candidates(narrowest).find(
    (place) =>
      Math.abs(place.offset) >= FIGURE_GAP &&
      fits(place, narrowest) &&
      fits(place, widest) &&
      sideOfMark(place, narrowest) === sideOfMark(place, widest),
  );
  return steady ?? (share <= 0.5 ? pastMark : beforeMark(figure));
}

export function leftWithin(place: FigurePlace, { width, figure, end, mark }: FigureRoom): number {
  return Math.max(0, Math.min(leftOf(place, end, mark), width - figure));
}
