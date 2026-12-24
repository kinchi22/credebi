import { moneySchema } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { barOf, drawsBar, FIGURE_GAP, figureWidth, holdsClearOfAnyMark, leftOf, placeFigure, scaleOf } from './budget-bar';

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

describe('figureWidth', () => {
  it('gives each character of a figure the advance of the monospaced face', () => {
    expect(figureWidth('400,000')).toBeCloseTo(7 * 7.2);
    expect(figureWidth('0')).toBeCloseTo(7.2);
  });
});

describe('leftOf', () => {
  it('measures a place from the start of the column, the end of the actual or the mark', () => {
    expect(leftOf({ from: 'start', offset: 6 }, 100, 200)).toBe(6);
    expect(leftOf({ from: 'end', offset: -20 }, 100, 200)).toBe(80);
    expect(leftOf({ from: 'mark', offset: 6 }, 100, 200)).toBe(206);
  });
});

describe('placeFigure', () => {
  const left = (end: number, mark: number | undefined, width = 400, figure = 50) =>
    leftOf(placeFigure({ width, figure, end, mark }), end, mark);

  it("sits inside a long bar's end", () => {
    expect(left(300, 350)).toBe(300 - FIGURE_GAP - 50);
  });

  it('sits inside a bar that only just holds it', () => {
    expect(left(50 + 2 * FIGURE_GAP, 350)).toBe(FIGURE_GAP);
  });

  it('sits beside a bar too short for it', () => {
    expect(left(50 + 2 * FIGURE_GAP - 1, 350)).toBe(50 + 3 * FIGURE_GAP - 1);
    expect(left(0, 350)).toBe(FIGURE_GAP);
    expect(left(10, undefined)).toBe(10 + FIGURE_GAP);
  });

  it('uses the whole column beside the bar, to its last pixel', () => {
    expect(left(40, undefined, 40 + FIGURE_GAP + 50)).toBe(40 + FIGURE_GAP);
  });

  it('moves beside the bar when the mark would cross it inside', () => {
    expect(left(300, 275)).toBe(300 + FIGURE_GAP);
  });

  it('stays inside when the mark only reaches its edges', () => {
    const inside = 300 - FIGURE_GAP - 50;
    expect(left(300, inside - 1)).toBe(inside);
    expect(left(300, inside + 51)).toBe(inside);
    expect(left(300, inside)).toBe(300 + FIGURE_GAP);
    expect(left(300, inside + 50)).toBe(300 + FIGURE_GAP);
  });

  it('goes past the mark when the mark would cross it beside the bar', () => {
    expect(left(10, 40)).toBe(40 + FIGURE_GAP);
  });

  it('goes before the mark when the bar fills the column', () => {
    expect(left(400, 380)).toBe(380 - FIGURE_GAP - 50);
  });

  it('stands before a mark behind the end, right to the start of the column', () => {
    expect(left(100, 56, 150)).toBe(0);
    expect(left(60, 60, 100)).toBe(60 - FIGURE_GAP - 50);
  });

  it('goes past a mark ahead of a short bar even with room before it', () => {
    expect(left(40, 80)).toBe(80 + FIGURE_GAP);
  });

  it("goes to the column's start when the mark lies past a figure there and there is no room beside the bar", () => {
    expect(left(1 / 3 * 128, 2 / 3 * 128, 128)).toBe(FIGURE_GAP);
  });

  it('gives up the gap rather than cross the mark or leave a narrow column', () => {
    expect(left(850 / 1200 * 128, 500 / 1200 * 128, 128)).toBe(0);
    expect(left(850 / 1200 * 94, 500 / 1200 * 94, 94)).toBeCloseTo(500 / 1200 * 94 + 1);
  });

  it.each([94, 110, 128, 160, 240, 600])(
    'stays in a column %i wide and clear of the mark',
    (width) => {
      for (const [budget, actual] of [
        [800, 400],
        [500, 850],
      ] as const) {
        const mark = (budget / 1200) * width;
        const at = left((actual / 1200) * width, mark, width);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at + 50).toBeLessThanOrEqual(width);
        expect(mark + 1 <= at || mark - 1 >= at + 50).toBe(true);
      }
    },
  );

  it('keeps a place chosen for a narrow column inside every wider one, clear of the mark', () => {
    const shares = [0, 0.05, 0.2, 0.33, 0.42, 0.5, 0.67, 0.8, 0.95, 1];
    for (const end of shares) {
      for (const budget of shares) {
        const chosen = placeFigure({ width: 110, figure: 50, end: end * 110, mark: budget * 110 });
        for (const width of [111, 150, 320, 900]) {
          const at = leftOf(chosen, end * width, budget * width);
          const clamped = Math.max(0, Math.min(at, width - 50));
          expect(budget * width + 1 <= clamped || budget * width - 1 >= clamped + 50).toBe(true);
        }
      }
    }
  });

  it('finds a place clear of any mark in a column wide enough to hold one', () => {
    const width = holdsClearOfAnyMark(50);
    expect(width).toBe(102);
    for (let mark = 0; mark <= width; mark += 1) {
      for (const end of [0, 20, 51, width]) {
        const at = left(end, mark, width);
        expect(at >= 0 && at + 50 <= width && (mark + 1 <= at || mark - 1 >= at + 50)).toBe(true);
      }
    }
  });

  it("starts a figure at the column's start when the column cannot hold it clear of the mark", () => {
    expect(left(20, 30, 40)).toBe(0);
    expect(left(0, 30, 70)).toBe(0);
  });
});
