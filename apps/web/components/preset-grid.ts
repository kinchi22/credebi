import { GRID_STEPS, MONTHS_A_YEAR } from './month-text';

export type YearIsValid = (year: number) => boolean;

function lowestPage(valid: YearIsValid, first: number): number {
  return valid(first) ? first : lowestPage(valid, first + 1);
}

function highestPage(valid: YearIsValid, first: number): number {
  return valid(first + MONTHS_A_YEAR - 1) ? first : highestPage(valid, first - 1);
}

function fittedPage(valid: YearIsValid, first: number): number {
  return highestPage(valid, lowestPage(valid, first));
}

export function firstYearOfPage(valid: YearIsValid, year: number): number {
  const origin = lowestPage(valid, 0);
  return fittedPage(valid, year - ((year - origin) % MONTHS_A_YEAR));
}

export function yearsOfPage(first: number): readonly number[] {
  return Array.from({ length: MONTHS_A_YEAR }, (_, offset) => first + offset);
}

export function pageBefore(valid: YearIsValid, first: number): number | undefined {
  return valid(first - 1) ? fittedPage(valid, first - MONTHS_A_YEAR) : undefined;
}

export function pageAfter(valid: YearIsValid, first: number): number | undefined {
  return valid(first + MONTHS_A_YEAR) ? fittedPage(valid, first + MONTHS_A_YEAR) : undefined;
}

function steppedWithin(step: number | undefined, index: number, count: number): number | undefined {
  if (step === undefined) {
    return undefined;
  }
  const next = index + step;
  return next < 0 || next >= count ? undefined : next;
}

export function gridMove(key: string, index: number, count: number): number | undefined {
  return steppedWithin(GRID_STEPS[key], index, count);
}

const MATRIX_ACROSS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

const MATRIX_DOWN: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };

export function matrixMove(
  key: string,
  index: number,
  count: number,
  columns: number,
): number | undefined {
  const down = MATRIX_DOWN[key];
  return steppedWithin(down === undefined ? MATRIX_ACROSS[key] : down * columns, index, count);
}
