import { calendarDaySchema, calendarMonthSchema } from '@repo/contracts';
import { monthAfter, monthCountOf, type MonthRange } from './assets-and-liabilities-trend';
import { type PresetGranularity } from './date-presets';
import { calendarDay, dateOf, daysAfter, lastDateOfMonth, monthOf, yearOf, type DayRange } from './search-range';

export type PeriodDirection = 'previous' | 'next';

export type PeriodStep = {
  readonly range: DayRange;
  readonly byDays: boolean;
};

export const STEP_FIELD = 'step';

export const STEP_BY_DAYS = 'days';

const SIGNS: Readonly<Record<PeriodDirection, number>> = { previous: -1, next: 1 };

const LAST_DATE_OF_EVERY_MONTH = 28;
const MILLISECONDS_IN_A_DAY = 86_400_000;

function wholeMonthsOf({ from, to }: DayRange): number | undefined {
  const start = dateOf(from);
  if (start > LAST_DATE_OF_EVERY_MONTH) {
    return undefined;
  }
  const startsAMonth = start === 1;
  const end = startsAMonth ? lastDateOfMonth(yearOf(to), monthOf(to) - 1) : start - 1;
  return dateOf(to) === end ? monthCountOf({ from, to }) - Number(!startsAMonth) : undefined;
}

function movedByMonths({ from, to }: DayRange, months: number): DayRange {
  const start = dateOf(from);
  return {
    from: calendarDay(yearOf(from), monthOf(from) - 1 + months, start),
    to: calendarDay(yearOf(to), monthOf(to) - 1 + months + Number(start === 1), start - 1),
  };
}

function steppedDays(range: DayRange, sign: number, byDays: boolean): PeriodStep {
  const months = byDays ? undefined : wholeMonthsOf(range);
  if (months !== undefined) {
    return { range: movedByMonths(range, sign * months), byDays: false };
  }
  const days = (Date.parse(range.to) - Date.parse(range.from)) / MILLISECONDS_IN_A_DAY + 1;
  return { range: { from: daysAfter(range.from, sign * days), to: daysAfter(range.to, sign * days) }, byDays: true };
}

function steppedMonths(range: MonthRange, sign: number): PeriodStep {
  const months = sign * monthCountOf(range);
  return { range: { from: monthAfter(range.from, months), to: monthAfter(range.to, months) }, byDays: false };
}

const UNITS = {
  day: { schema: calendarDaySchema, stepped: steppedDays },
  month: { schema: calendarMonthSchema, stepped: steppedMonths },
} as const;

export function periodStep(
  range: DayRange,
  granularity: PresetGranularity,
  direction: PeriodDirection,
  byDays: boolean,
): PeriodStep | undefined {
  const { schema, stepped } = UNITS[granularity];
  const inCalendar = ({ from, to }: DayRange): boolean => schema.safeParse(from).success && schema.safeParse(to).success;
  if (!inCalendar(range) || range.from > range.to) {
    return undefined;
  }
  const target = stepped(range, SIGNS[direction], byDays);
  return inCalendar(target.range) ? target : undefined;
}
