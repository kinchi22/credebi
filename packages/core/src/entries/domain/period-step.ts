import { calendarDaySchema, calendarMonthSchema } from '@repo/contracts';
import { monthAfter } from './assets-and-liabilities-trend';
import { type PresetGranularity } from './date-presets';
import { calendarDay, dateOf, daysAfter, lastDateOfMonth, monthOf, yearOf, type DayRange } from './search-range';

export type PeriodDirection = 'previous' | 'next';

const SIGNS: Readonly<Record<PeriodDirection, number>> = { previous: -1, next: 1 };

const LAST_DATE_OF_EVERY_MONTH = 28;
const MILLISECONDS_IN_A_DAY = 86_400_000;

const monthIndexOf = (day: string): number => yearOf(day) * 12 + monthOf(day) - 1;

function wholeMonthsOf({ from, to }: DayRange): number | undefined {
  const start = dateOf(from);
  if (start > LAST_DATE_OF_EVERY_MONTH) {
    return undefined;
  }
  const startsAMonth = start === 1;
  const end = startsAMonth ? lastDateOfMonth(yearOf(to), monthOf(to) - 1) : start - 1;
  return dateOf(to) === end ? monthIndexOf(to) - monthIndexOf(from) + Number(startsAMonth) : undefined;
}

function movedByMonths({ from, to }: DayRange, months: number): DayRange {
  const start = dateOf(from);
  return {
    from: calendarDay(yearOf(from), monthOf(from) - 1 + months, start),
    to: calendarDay(yearOf(to), monthOf(to) - 1 + months + Number(start === 1), start - 1),
  };
}

function steppedDays(range: DayRange, sign: number): DayRange {
  const months = wholeMonthsOf(range);
  if (months !== undefined) {
    return movedByMonths(range, sign * months);
  }
  const days = (Date.parse(range.to) - Date.parse(range.from)) / MILLISECONDS_IN_A_DAY + 1;
  return { from: daysAfter(range.from, sign * days), to: daysAfter(range.to, sign * days) };
}

function steppedMonths({ from, to }: DayRange, sign: number): DayRange {
  const months = sign * (monthIndexOf(to) - monthIndexOf(from) + 1);
  return { from: monthAfter(from, months), to: monthAfter(to, months) };
}

const UNITS = {
  day: { schema: calendarDaySchema, stepped: steppedDays },
  month: { schema: calendarMonthSchema, stepped: steppedMonths },
} as const;

export function periodStep(
  range: DayRange,
  granularity: PresetGranularity,
  direction: PeriodDirection,
): DayRange | undefined {
  const { schema, stepped } = UNITS[granularity];
  const inCalendar = ({ from, to }: DayRange): boolean => schema.safeParse(from).success && schema.safeParse(to).success;
  if (!inCalendar(range) || range.from > range.to) {
    return undefined;
  }
  const target = stepped(range, SIGNS[direction]);
  return inCalendar(target) ? target : undefined;
}
