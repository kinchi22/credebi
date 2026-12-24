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

const endsBeforeMark = (place: FigurePlace, { figure, end, mark }: FigureRoom): boolean =>
  mark !== undefined && mark - MARK_WIDTH / 2 >= leftOf(place, end, mark) + figure;

const fits = (place: FigurePlace, room: FigureRoom): boolean => {
  const { width, figure, end, mark } = room;
  const left = leftOf(place, end, mark);
  const clear = mark === undefined || endsBeforeMark(place, room) || mark + MARK_WIDTH / 2 <= left;
  return clear && left >= 0 && left + figure <= width;
};

function candidates({ figure, end, mark }: FigureRoom): readonly FigurePlace[] {
  return [
    { from: 'end', offset: -FIGURE_GAP - figure },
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
  readonly mark: number;
};

export function placeUnmeasured({ figure, end, mark }: FigureShares, range: ColumnRange): FigurePlace {
  const onRoomierSide = mark <= 0.5 ? pastMark : beforeMark(figure);
  if (range === 'narrow') {
    return onRoomierSide;
  }
  const roomAt = (width: number): FigureRoom => ({ width, figure, end: end * width, mark: mark * width });
  const [narrowest, widest] = [roomAt(WIDE_COLUMN), roomAt(WIDEST_COLUMN)];
  const steady = candidates(narrowest).find(
    (place) =>
      Math.abs(place.offset) >= FIGURE_GAP &&
      fits(place, narrowest) &&
      fits(place, widest) &&
      endsBeforeMark(place, narrowest) === endsBeforeMark(place, widest),
  );
  return steady ?? onRoomierSide;
}

export function leftWithin(place: FigurePlace, { width, figure, end, mark }: FigureRoom): number {
  return Math.max(0, Math.min(leftOf(place, end, mark), width - figure));
}
