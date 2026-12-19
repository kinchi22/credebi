import { describe, expect, it } from 'vitest';
import {
  FIRST_CALENDAR_DAY,
  LAST_CALENDAR_DAY,
  calendarDaySchema,
  calendarMonthSchema,
  calendarYearSchema,
} from './calendar';

describe('calendarYearSchema', () => {
  it.each([1, 2026, 9999])('accepts the year %s', (year) => {
    expect(calendarYearSchema.safeParse(year).success).toBe(true);
  });

  it.each([0, 10000, -1, 2026.5])('refuses the year %s', (year) => {
    expect(calendarYearSchema.safeParse(year).success).toBe(false);
  });
});

describe('calendarMonthSchema', () => {
  it.each(['2026-01', '2026-12', '0001-06', '9999-12'])('accepts %s as a calendar month', (month) => {
    expect(calendarMonthSchema.safeParse(month).success).toBe(true);
  });

  it.each([
    ['a month numbered 13', '2026-13'],
    ['a month numbered 0', '2026-00'],
    ['a month of one digit', '2026-6'],
    ['a calendar day', '2026-06-01'],
    ['the year 0000', '0000-06'],
    ['a year of five digits', '12026-06'],
    ['a month before its year', '06-2026'],
    ['an empty text', ''],
  ])('refuses %s', (_case, month) => {
    expect(calendarMonthSchema.safeParse(month).success).toBe(false);
  });
});

describe('calendarDaySchema', () => {
  it.each(['0001-01-01', '2024-02-29', '9999-12-31'])('accepts %s as a calendar day', (day) => {
    expect(calendarDaySchema.safeParse(day).success).toBe(true);
  });

  it.each([
    ['the year 0000', '0000-01-01'],
    ['the last day of the year 0000', '0000-12-31'],
    ['a day that does not exist', '2026-02-30'],
    ['a calendar month', '2026-06'],
    ['an empty text', ''],
  ])('refuses %s', (_case, day) => {
    expect(calendarDaySchema.safeParse(day).success).toBe(false);
  });

  it('accepts the first and last calendar day', () => {
    expect([FIRST_CALENDAR_DAY, LAST_CALENDAR_DAY]).toEqual(['0001-01-01', '9999-12-31']);
    expect(calendarDaySchema.safeParse(FIRST_CALENDAR_DAY).success).toBe(true);
    expect(calendarDaySchema.safeParse(LAST_CALENDAR_DAY).success).toBe(true);
  });
});
