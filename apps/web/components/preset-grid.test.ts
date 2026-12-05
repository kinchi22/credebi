import { describe, expect, it } from 'vitest';
import { isCalendarYear } from './month-text';
import { firstYearOfPage, gridMove, pageAfter, matrixMove, pageBefore, yearsOfPage } from './preset-grid';

describe('firstYearOfPage', () => {
  it('starts the page that holds a year at a multiple of twelve from the first year', () => {
    expect(firstYearOfPage(isCalendarYear, 1)).toBe(1);
    expect(firstYearOfPage(isCalendarYear, 12)).toBe(1);
    expect(firstYearOfPage(isCalendarYear, 13)).toBe(13);
    expect(firstYearOfPage(isCalendarYear, 2026)).toBe(2017);
  });

  it('keeps the last page whole by starting it twelve years before the end', () => {
    expect(firstYearOfPage(isCalendarYear, 9999)).toBe(9988);
    expect(firstYearOfPage(isCalendarYear, 9990)).toBe(9985);
  });
});

describe('yearsOfPage', () => {
  it('lists twelve consecutive years', () => {
    expect(yearsOfPage(2025)).toHaveLength(12);
    expect(yearsOfPage(2025)[0]).toBe(2025);
    expect(yearsOfPage(2025).at(-1)).toBe(2036);
  });
});

describe('pageAfter and pageBefore', () => {
  it('move by a whole page', () => {
    expect(pageAfter(isCalendarYear, 2025)).toBe(2037);
    expect(pageBefore(isCalendarYear, 2025)).toBe(2013);
  });

  it('stop at the first and the last page', () => {
    expect(pageBefore(isCalendarYear, 1)).toBeUndefined();
    expect(pageBefore(isCalendarYear, 5)).toBe(1);
    expect(pageAfter(isCalendarYear, 9988)).toBeUndefined();
    expect(pageAfter(isCalendarYear, 9980)).toBe(9988);
  });
});

describe('gridMove', () => {
  it('moves one across and a row down or up', () => {
    expect(gridMove('ArrowRight', 5, 12)).toBe(6);
    expect(gridMove('ArrowLeft', 5, 12)).toBe(4);
    expect(gridMove('ArrowDown', 5, 12)).toBe(9);
    expect(gridMove('ArrowUp', 5, 12)).toBe(1);
  });

  it('reaches the first and the last choice', () => {
    expect(gridMove('ArrowLeft', 1, 12)).toBe(0);
    expect(gridMove('ArrowUp', 4, 12)).toBe(0);
    expect(gridMove('ArrowRight', 10, 12)).toBe(11);
  });

  it('goes nowhere past an edge', () => {
    expect(gridMove('ArrowLeft', 0, 12)).toBeUndefined();
    expect(gridMove('ArrowRight', 11, 12)).toBeUndefined();
    expect(gridMove('ArrowUp', 2, 12)).toBeUndefined();
    expect(gridMove('ArrowDown', 9, 12)).toBeUndefined();
  });

  it('ignores any other key', () => {
    expect(gridMove('Enter', 5, 12)).toBeUndefined();
  });
});

describe('matrixMove', () => {
  it('moves one across and a row of three down or up', () => {
    expect(matrixMove('ArrowRight', 4, 15, 3)).toBe(5);
    expect(matrixMove('ArrowLeft', 4, 15, 3)).toBe(3);
    expect(matrixMove('ArrowDown', 4, 15, 3)).toBe(7);
    expect(matrixMove('ArrowUp', 4, 15, 3)).toBe(1);
  });

  it('goes nowhere past an edge', () => {
    expect(matrixMove('ArrowLeft', 0, 15, 3)).toBeUndefined();
    expect(matrixMove('ArrowRight', 14, 15, 3)).toBeUndefined();
    expect(matrixMove('ArrowUp', 2, 15, 3)).toBeUndefined();
    expect(matrixMove('ArrowDown', 12, 15, 3)).toBeUndefined();
  });

  it('ignores the paging keys', () => {
    expect(matrixMove('PageUp', 5, 15, 3)).toBeUndefined();
    expect(matrixMove('PageDown', 5, 15, 3)).toBeUndefined();
  });
});
