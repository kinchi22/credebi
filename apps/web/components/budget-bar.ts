import { type BudgetFigures } from '@repo/core/budget';
import { typeScale } from '@repo/ui/tokens';

export const FIGURE_GAP = 6;

export const MARK_WIDTH = 2;

const MONOSPACE_ADVANCE = 0.6;

export const figureWidth = (text: string): number => text.length * typeScale['figure-sm'].fontSize * MONOSPACE_ADVANCE;

export const holdsClearOfAnyMark = (figure: number): number => 2 * figure + MARK_WIDTH;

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

export function placeFigure({ width, figure, end, mark }: FigureRoom): FigurePlace {
  const fits = (place: FigurePlace): boolean => {
    const left = leftOf(place, end, mark);
    const clear =
      mark === undefined || mark + MARK_WIDTH / 2 <= left || mark - MARK_WIDTH / 2 >= left + figure;
    return clear && left >= 0 && left + figure <= width;
  };
  const inside: FigurePlace = { from: 'end', offset: -FIGURE_GAP - figure };
  if (leftOf(inside, end, mark) >= FIGURE_GAP && fits(inside)) {
    return inside;
  }
  const start: FigurePlace = { from: 'start', offset: 0 };
  const pastMark: FigurePlace = { from: 'mark', offset: FIGURE_GAP };
  const beforeMark: FigurePlace = { from: 'mark', offset: -FIGURE_GAP - figure };
  const others: readonly FigurePlace[] = [
    { from: 'end', offset: FIGURE_GAP },
    mark !== undefined && mark > end ? pastMark : beforeMark,
    { from: 'start', offset: FIGURE_GAP },
    start,
    pastMark,
    { from: 'mark', offset: MARK_WIDTH / 2 },
  ];
  return others.find(fits) ?? start;
}
