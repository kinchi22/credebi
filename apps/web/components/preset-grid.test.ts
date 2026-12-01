import { describe, expect, it } from 'vitest';
import { LAST_YEAR, YEARS_A_PAGE, firstYearOfPage, gridMove, pageAfter, pageBefore, yearsOfPage } from './preset-grid';

describe('firstYearOfPage', () => {
  it('starts the page that holds a year at a multiple of twelve from the first year', () => {
    expect(firstYearOfPage(1)).toBe(1);
    expect(firstYearOfPage(12)).toBe(1);
    expect(firstYearOfPage(13)).toBe(13);
    expect(firstYearOfPage(2026)).toBe(2017);
  });

  it('keeps the last page whole by starting it twelve years before the end', () => {
    expect(firstYearOfPage(9999)).toBe(LAST_YEAR - YEARS_A_PAGE + 1);
    expect(firstYearOfPage(9990)).toBe(9985);
  });
});

describe('yearsOfPage', () => {
  it('lists twelve consecutive years', () => {
    expect(yearsOfPage(2025)).toHaveLength(YEARS_A_PAGE);
    expect(yearsOfPage(2025)[0]).toBe(2025);
    expect(yearsOfPage(2025).at(-1)).toBe(2036);
  });
});

describe('pageAfter and pageBefore', () => {
  it('move by a whole page', () => {
    expect(pageAfter(2025)).toBe(2037);
    expect(pageBefore(2025)).toBe(2013);
  });

  it('stop at the first and the last page', () => {
    expect(pageBefore(1)).toBeUndefined();
    expect(pageBefore(5)).toBe(1);
    expect(pageAfter(9988)).toBeUndefined();
    expect(pageAfter(9980)).toBe(9988);
  });
});

describe('gridMove', () => {
  it('moves one across and a row down or up', () => {
    expect(gridMove('ArrowRight', 5, 12, 4)).toBe(6);
    expect(gridMove('ArrowLeft', 5, 12, 4)).toBe(4);
    expect(gridMove('ArrowDown', 5, 12, 4)).toBe(9);
    expect(gridMove('ArrowUp', 5, 12, 4)).toBe(1);
  });

  it('reaches the first and the last choice', () => {
    expect(gridMove('ArrowLeft', 1, 12, 4)).toBe(0);
    expect(gridMove('ArrowUp', 4, 12, 4)).toBe(0);
    expect(gridMove('ArrowRight', 10, 12, 4)).toBe(11);
  });

  it('goes nowhere past an edge', () => {
    expect(gridMove('ArrowLeft', 0, 12, 4)).toBeUndefined();
    expect(gridMove('ArrowRight', 11, 12, 4)).toBeUndefined();
    expect(gridMove('ArrowUp', 2, 12, 4)).toBeUndefined();
    expect(gridMove('ArrowDown', 9, 12, 4)).toBeUndefined();
  });

  it('ignores any other key', () => {
    expect(gridMove('Enter', 5, 12, 4)).toBeUndefined();
  });
});
