import { calendarMonthSchema, calendarYearSchema } from '@repo/contracts';
import { monthAfter, monthOf } from '@repo/core/entries';

export const MONTHS_A_YEAR = 12;

const GRID_COLUMNS = 4;

const isCalendarMonth = (month: string): boolean => calendarMonthSchema.safeParse(month).success;

export const yearText = (year: number): string => String(year).padStart(4, '0');

export const isCalendarYear = (year: number): boolean => calendarYearSchema.safeParse(year).success;

export const monthText = (month: string): string => month.replace('-', '/');

export function steppedMonth(month: string, count: number): string | undefined {
  const stepped = monthAfter(month, count);
  return isCalendarMonth(stepped) ? stepped : undefined;
}

export function monthsOfYear(month: string): readonly string[] {
  const first = monthAfter(month, 1 - monthOf(month));
  return Array.from({ length: MONTHS_A_YEAR }, (_, offset) => monthAfter(first, offset));
}

export const GRID_STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -GRID_COLUMNS,
  ArrowDown: GRID_COLUMNS,
  PageUp: MONTHS_A_YEAR,
  PageDown: -MONTHS_A_YEAR,
};
