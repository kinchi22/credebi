import { type BudgetFigures } from '@repo/core/budget';

export const FIGURE_GAP = 6;

const MARK_HALF = 1;

export type Bar = {
  readonly budget: number;
  readonly within: number;
  readonly over: number;
  readonly end: number;
};

export type BarKind = 'revenue' | 'expense' | 'net';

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

export type FigurePlace = { readonly left: number; readonly inside: boolean };

export function placeFigure({ width, figure, end, mark }: FigureRoom): FigurePlace {
  const fits = ({ left, inside }: FigurePlace): boolean =>
    left >= 0 &&
    (inside || left + figure <= width) &&
    (mark === undefined || mark + MARK_HALF <= left || mark - MARK_HALF >= left + figure);
  const insideBefore = (edge: number): FigurePlace => ({ left: edge - FIGURE_GAP - figure, inside: true });
  const beside = (edge: number): FigurePlace => ({ left: edge + FIGURE_GAP, inside: false });
  const atEnd = insideBefore(end);
  if (atEnd.left >= FIGURE_GAP && fits(atEnd)) {
    return atEnd;
  }
  const others = [beside(end), ...(mark === undefined ? [] : [mark > end ? beside(mark) : insideBefore(mark)])];
  return others.find(fits) ?? beside(end);
}
