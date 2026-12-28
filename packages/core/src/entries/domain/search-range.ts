import { domainError, err, ok, type DomainError, type Err, type Result } from '@repo/contracts';
import { parseDay } from '../../accounts/domain/account';

export type DayRange = {
  readonly from: string;
  readonly to: string;
};

export type OpenDayRange = Partial<Pick<DayRange, 'from'>> & Pick<DayRange, 'to'>;

export function reversedRange(from: string, to: string): Err<DomainError> {
  return err(
    domainError('INVALID_INPUT', `A day range cannot end (${to}) before it starts (${from}).`),
  );
}

export function makeDayRange({ from, to }: DayRange): Result<DayRange, DomainError> {
  const first = parseDay(from);
  if (!first.ok) {
    return first;
  }
  const last = parseDay(to);
  if (!last.ok) {
    return last;
  }
  return from > to ? reversedRange(from, to) : ok({ from, to });
}

export function calendarDay(year: number, monthIndex: number, date: number): string {
  const instant = new Date(0);
  instant.setUTCFullYear(year, monthIndex, date);
  return instant.toISOString().slice(0, 10);
}

export function yearOf(day: string): number {
  return Number(day.slice(0, 4));
}

export function monthOf(day: string): number {
  return Number(day.slice(5, 7));
}

export function dateOf(day: string): number {
  return Number(day.slice(8, 10));
}

export function monthIndexOf(dayOrMonth: string): number {
  return yearOf(dayOrMonth) * 12 + monthOf(dayOrMonth) - 1;
}

export function weekdayOf(day: string): number {
  return new Date(day).getUTCDay();
}

export function lastDateOfMonth(year: number, monthIndex: number): number {
  return dateOf(calendarDay(year, monthIndex + 1, 0));
}

export function monthsAfter(day: string, months: number): string {
  const year = yearOf(day);
  const monthIndex = monthOf(day) - 1 + months;
  return calendarDay(year, monthIndex, Math.min(dateOf(day), lastDateOfMonth(year, monthIndex)));
}

export function daysAfter(day: string, days: number): string {
  return calendarDay(yearOf(day), monthOf(day) - 1, dateOf(day) + days);
}

export function firstDayOfLastMonths(today: string, months: number): string {
  return daysAfter(monthsAfter(today, -months), 1);
}

export function lastDayOfNextMonths(today: string, months: number): string {
  return daysAfter(monthsAfter(today, months), -1);
}

export function monthsRange(year: number, firstMonthIndex: number, months: number): DayRange {
  return {
    from: calendarDay(year, firstMonthIndex, 1),
    to: calendarDay(year, firstMonthIndex + months, 0),
  };
}

export function calendarMonth(day: string): DayRange {
  return monthsRange(yearOf(day), monthOf(day) - 1, 1);
}

export function defaultSearchRange(today: string): DayRange {
  return { from: firstDayOfLastMonths(today, 1), to: today };
}
