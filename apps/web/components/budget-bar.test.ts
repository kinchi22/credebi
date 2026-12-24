import { moneySchema } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { barOf, drawsBar, FIGURE_GAP, placeFigure, scaleOf } from './budget-bar';

const figures = (budget: number, actual: number) => ({
  budget: moneySchema.parse(budget),
  actual: moneySchema.parse(actual),
});

describe('drawsBar', () => {
  it('draws no bar for a Net income planned at 0 or less', () => {
    expect(drawsBar('net', figures(1, -5))).toBe(true);
    expect(drawsBar('net', figures(0, 5))).toBe(false);
    expect(drawsBar('net', figures(-1, 5))).toBe(false);
  });

  it('draws a bar for revenue and expense with a Budget of 0', () => {
    expect(drawsBar('revenue', figures(0, 5))).toBe(true);
    expect(drawsBar('expense', figures(0, 5))).toBe(true);
  });
});

describe('scaleOf', () => {
  it('is the largest Budget or actual of the rows it is given', () => {
    expect(scaleOf([figures(100, 20), figures(40, 180)])).toBe(180);
    expect(scaleOf([figures(300, 20), figures(40, 180)])).toBe(300);
  });

  it('is 0 with no rows, or none with anything planned or spent', () => {
    expect(scaleOf([])).toBe(0);
    expect(scaleOf([figures(0, -20)])).toBe(0);
  });
});

describe('barOf', () => {
  it('draws the track to the Budget and the actual within it', () => {
    expect(barOf(figures(100, 40), 200)).toEqual({ budget: 0.5, within: 0.2, over: 0, end: 0.2 });
  });

  it('has nothing over a Budget exactly met', () => {
    expect(barOf(figures(100, 100), 200)).toEqual({ budget: 0.5, within: 0.5, over: 0, end: 0.5 });
  });

  it('starts the part over a Budget where the Budget ends', () => {
    expect(barOf(figures(100, 180), 200)).toEqual({ budget: 0.5, within: 0.5, over: 0.4, end: 0.9 });
  });

  it('is all over for a Budget of 0', () => {
    expect(barOf(figures(0, 50), 200)).toEqual({ budget: 0, within: 0, over: 0.25, end: 0.25 });
  });

  it('draws no actual of 0 or less', () => {
    expect(barOf(figures(100, 0), 200)).toEqual({ budget: 0.5, within: 0, over: 0, end: 0 });
    expect(barOf(figures(100, -60), 200)).toEqual({ budget: 0.5, within: 0, over: 0, end: 0 });
  });

  it('draws nothing on a scale of 0', () => {
    expect(barOf(figures(0, 0), 0)).toEqual({ budget: 0, within: 0, over: 0, end: 0 });
  });
});

describe('placeFigure', () => {
  const place = (end: number, mark: number, figure = 50, width = 400) =>
    placeFigure({ width, figure, end, mark });

  it("sits inside a long bar's end", () => {
    expect(place(300, 350)).toEqual({ left: 300 - FIGURE_GAP - 50, inside: true });
  });

  it('sits inside a bar that only just holds it', () => {
    expect(place(50 + 2 * FIGURE_GAP, 350)).toEqual({ left: FIGURE_GAP, inside: true });
  });

  it('sits beside a bar too short for it', () => {
    expect(place(50 + 2 * FIGURE_GAP - 1, 350)).toEqual({ left: 50 + 3 * FIGURE_GAP - 1, inside: false });
    expect(place(0, 350)).toEqual({ left: FIGURE_GAP, inside: false });
  });

  it('moves beside the bar when the mark would cross it inside', () => {
    expect(place(300, 275)).toEqual({ left: 300 + FIGURE_GAP, inside: false });
  });

  it('stays inside when the mark only reaches its edges', () => {
    const left = 300 - FIGURE_GAP - 50;
    expect(place(300, left - 1)).toEqual({ left, inside: true });
    expect(place(300, left + 51)).toEqual({ left, inside: true });
    expect(place(300, left)).toEqual({ left: 300 + FIGURE_GAP, inside: false });
    expect(place(300, left + 50)).toEqual({ left: 300 + FIGURE_GAP, inside: false });
  });

  it('goes past the mark when the mark would cross it beside the bar', () => {
    expect(place(10, 40)).toEqual({ left: 40 + FIGURE_GAP, inside: false });
  });

  it('goes inside before the mark when the bar fills the row', () => {
    expect(place(400, 380)).toEqual({ left: 380 - FIGURE_GAP - 50, inside: true });
  });

  it('stays beside the bar when there is room nowhere', () => {
    expect(place(20, 30, 50, 40)).toEqual({ left: 20 + FIGURE_GAP, inside: false });
  });

  it('uses the whole row beside the bar, to its last pixel', () => {
    expect(place(40, 0, 50, 40 + FIGURE_GAP + 50)).toEqual({ left: 40 + FIGURE_GAP, inside: false });
  });

  it('goes past a mark beyond the bar that ends on the last pixel of the row', () => {
    expect(place(10, 40, 50, 40 + FIGURE_GAP + 50)).toEqual({ left: 40 + FIGURE_GAP, inside: false });
  });

  it('goes before the mark only when it fits there', () => {
    const mark = 50 + 2 * FIGURE_GAP;
    expect(place(100, mark, 50, 100)).toEqual({ left: FIGURE_GAP, inside: true });
    expect(place(100, mark - 1, 50, 100)).toEqual({ left: 100 + FIGURE_GAP, inside: false });
  });

  it('sits beside a short bar with no mark', () => {
    expect(placeFigure({ width: 400, figure: 50, end: 10, mark: undefined })).toEqual({
      left: 10 + FIGURE_GAP,
      inside: false,
    });
  });

  it('has no mark to avoid where none is drawn', () => {
    expect(placeFigure({ width: 400, figure: 50, end: 300, mark: undefined })).toEqual({
      left: 300 - FIGURE_GAP - 50,
      inside: true,
    });
  });
});
