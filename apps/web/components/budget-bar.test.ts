import { moneySchema } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { barOf, drawsBar, FIGURE_GAP, figureWidth, leftOf, leftWithin, placeFigure, placeUnmeasured, WIDE_COLUMN, scaleOf } from './budget-bar';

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
    expect(left(50 + FIGURE_GAP - 1, 350)).toBe(50 + 2 * FIGURE_GAP - 1);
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

  it("starts a figure at the column's start when the column cannot hold it clear of the mark", () => {
    expect(left(20, 30, 40)).toBe(0);
    expect(left(0, 30, 70)).toBe(0);
  });
});

describe('placeUnmeasured', () => {
  const unmeasured = (width: number, figure: number, budget: number, actual: number) => {
    const range = width < WIDE_COLUMN ? 'narrow' : 'wide';
    const place = placeUnmeasured({ figure, end: actual, mark: budget }, range);
    return leftWithin(place, { width, figure, end: actual * width, mark: budget * width });
  };

  const crossed = (width: number, figure: number, budget: number, actual: number): boolean => {
    const mark = budget * width;
    const holds = mark - 1 >= figure || mark + 1 + figure <= width;
    const at = unmeasured(width, figure, budget, actual);
    return at + figure > width || (holds && mark + 1 > at + 1e-9 && mark - 1 < at + figure - 1e-9);
  };

  it('keeps the mark off a figure whose Budget is just short of the actual, in a wide column', () => {
    expect(crossed(600, 64.8, 985 / 1000, 1)).toBe(false);
  });

  it.each([28.8, 64.8, 108])(
    'keeps a figure %s wide inside every column and clear of every mark the column can hold it from',
    (figure) => {
      const widths = [figure, figure * 1.5, 117, 132, 151, 240, 319, 320, 400, 600, 1100, 4000].filter(
        (width) => width >= figure,
      );
      const shares = Array.from({ length: 201 }, (_, step) => step / 200);
      const failures = shares.flatMap((budget) =>
        shares.flatMap((actual) =>
          widths
            .filter((width) => crossed(width, figure, budget, actual))
            .map((width) => ({ width, budget, actual })),
        ),
      );
      expect(failures.slice(0, 5)).toEqual([]);
    },
  );

  it("sits inside a long bar's end where that stays clear at every width it serves", () => {
    expect(unmeasured(600, 50, 1, 0.9)).toBeCloseTo(0.9 * 600 - FIGURE_GAP - 50);
  });

  it('sits beside a short bar where that stays clear at every width it serves', () => {
    expect(unmeasured(600, 50, 0.9, 0.1)).toBeCloseTo(0.1 * 600 + FIGURE_GAP);
  });

  it('stands on the roomier side of a mark the bar\'s end cannot be trusted near', () => {
    expect(unmeasured(600, 64.8, 985 / 1000, 1)).toBeCloseTo(0.985 * 600 - FIGURE_GAP - 64.8);
    expect(unmeasured(100, 50, 0.3, 0.3)).toBeCloseTo(0.3 * 100 + FIGURE_GAP);
  });

  it('sits past a mark in the middle of a narrow column, and before one beyond it', () => {
    expect(unmeasured(200, 50, 0.5, 0.2)).toBe(0.5 * 200 + FIGURE_GAP);
    expect(unmeasured(200, 50, 0.6, 0.2)).toBe(0.6 * 200 - FIGURE_GAP - 50);
  });

  it('keeps the gap for a place it reuses across wide columns', () => {
    const budget = 54 / WIDE_COLUMN;
    expect(unmeasured(600, 50, budget, 0)).toBe(budget * 600 + FIGURE_GAP);
  });
});
