export const YEARS_A_PAGE = 12;

export const FIRST_YEAR = 1;

export const LAST_YEAR = 9999;

const LAST_PAGE_START = LAST_YEAR - YEARS_A_PAGE + 1;

const clampedPage = (first: number): number => Math.min(Math.max(first, FIRST_YEAR), LAST_PAGE_START);

export function firstYearOfPage(year: number): number {
  return clampedPage(year - ((year - FIRST_YEAR) % YEARS_A_PAGE));
}

export function yearsOfPage(first: number): readonly number[] {
  return Array.from({ length: YEARS_A_PAGE }, (_, offset) => first + offset);
}

export function pageBefore(first: number): number | undefined {
  return first <= FIRST_YEAR ? undefined : clampedPage(first - YEARS_A_PAGE);
}

export function pageAfter(first: number): number | undefined {
  return first >= LAST_PAGE_START ? undefined : clampedPage(first + YEARS_A_PAGE);
}

export function gridMove(key: string, index: number, count: number, columns: number): number | undefined {
  const steps: Readonly<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  };
  const step = steps[key];
  if (step === undefined) {
    return undefined;
  }
  const next = index + step;
  return next < 0 || next >= count ? undefined : next;
}
