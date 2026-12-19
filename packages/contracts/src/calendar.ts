import { z } from 'zod';

const FIRST_YEAR = 1;
const LAST_YEAR = 9999;
const YEAR_WIDTH = 4;

export const calendarYearSchema = z.number().int().min(FIRST_YEAR).max(LAST_YEAR);

const yearOfText = (text: string): number => Number(text.slice(0, YEAR_WIDTH));

const inCalendarYears = (text: string): boolean => calendarYearSchema.safeParse(yearOfText(text)).success;

export const yearText = (year: number): string => String(year).padStart(YEAR_WIDTH, '0');

export const FIRST_CALENDAR_DAY = `${yearText(FIRST_YEAR)}-01-01`;
export const LAST_CALENDAR_DAY = `${yearText(LAST_YEAR)}-12-31`;

export const calendarMonthSchema = z
  .string()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)
  .refine(inCalendarYears);

export const calendarDaySchema = z.iso.date().refine(inCalendarYears);
