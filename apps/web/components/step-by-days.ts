import { STEP_BY_DAYS, type DayRange, type PeriodStep } from '@repo/core/entries';

export type HeldStep = PeriodStep | 'submitted';

export type PageRange = {
  readonly from: string | undefined;
  readonly to: string | undefined;
};

const holds = (fields: DayRange, { from, to }: PageRange): boolean => fields.from === from && fields.to === to;

export function stepsByDays(
  fields: DayRange,
  held: HeldStep | undefined,
  page: PageRange,
  pageStep: string | null,
): boolean {
  if (held === 'submitted') {
    return false;
  }
  if (held !== undefined && holds(fields, held.range)) {
    return held.byDays;
  }
  return pageStep === STEP_BY_DAYS && holds(fields, page);
}
