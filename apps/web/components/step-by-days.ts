import { STEP_BY_DAYS, sameRange, type DayRange, type PeriodStep } from '@repo/core/entries';

export type LastSubmit = PeriodStep | 'withoutStep';

export function stepsByDays(
  fields: DayRange,
  lastSubmit: LastSubmit | undefined,
  page: DayRange,
  pageStep: string | null,
): boolean {
  if (lastSubmit === 'withoutStep') {
    return false;
  }
  if (lastSubmit !== undefined && sameRange(fields, lastSubmit.range)) {
    return lastSubmit.byDays;
  }
  return pageStep === STEP_BY_DAYS && sameRange(fields, page);
}
