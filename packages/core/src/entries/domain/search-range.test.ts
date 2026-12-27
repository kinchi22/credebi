import { describe, expect, it } from 'vitest';
import { domainError, err, ok } from '@repo/contracts';
import { calendarMonth, defaultSearchRange, makeDayRange, weekdayOf } from './search-range';

describe('defaultSearchRange', () => {
  it('runs from the day after the same day a month back, through today', () => {
    expect(defaultSearchRange('2026-09-15')).toEqual({ from: '2026-08-16', to: '2026-09-15' });
  });

  it('takes the last day of a month back that has no such day before adding one', () => {
    expect(defaultSearchRange('2026-03-31')).toEqual({ from: '2026-03-01', to: '2026-03-31' });
  });

  it('takes the 29th of a leap February as the last day a month back', () => {
    expect(defaultSearchRange('2024-03-31')).toEqual({ from: '2024-03-01', to: '2024-03-31' });
    expect(defaultSearchRange('2024-03-29')).toEqual({ from: '2024-03-01', to: '2024-03-29' });
  });

  it('clamps a day that a short month back lacks, even when the month is not February', () => {
    expect(defaultSearchRange('2026-05-31')).toEqual({ from: '2026-05-01', to: '2026-05-31' });
    expect(defaultSearchRange('2026-03-30')).toEqual({ from: '2026-03-01', to: '2026-03-30' });
  });

  it('keeps a day that the month back has, at the end of a long month', () => {
    expect(defaultSearchRange('2026-08-31')).toEqual({ from: '2026-08-01', to: '2026-08-31' });
    expect(defaultSearchRange('2026-07-30')).toEqual({ from: '2026-07-01', to: '2026-07-30' });
    expect(defaultSearchRange('2026-02-28')).toEqual({ from: '2026-01-29', to: '2026-02-28' });
  });

  it('crosses the turn of the year back into December', () => {
    expect(defaultSearchRange('2026-01-15')).toEqual({ from: '2025-12-16', to: '2026-01-15' });
    expect(defaultSearchRange('2026-01-31')).toEqual({ from: '2026-01-01', to: '2026-01-31' });
  });

  it('starts on the second of the month when today is the first', () => {
    expect(defaultSearchRange('2026-03-01')).toEqual({ from: '2026-02-02', to: '2026-03-01' });
  });

  it('crosses into the next month when the day a month back is the last of its month', () => {
    expect(defaultSearchRange('2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('writes a year before 1000 with four digits', () => {
    expect(defaultSearchRange('0999-02-10')).toEqual({ from: '0999-01-11', to: '0999-02-10' });
  });
});

describe('calendarMonth', () => {
  it('runs from the first day to the last of the month holding a day in its middle', () => {
    expect(calendarMonth('2026-09-15')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
  });

  it('gives the same month for its first day and its last', () => {
    expect(calendarMonth('2026-07-01')).toEqual({ from: '2026-07-01', to: '2026-07-31' });
    expect(calendarMonth('2026-07-31')).toEqual({ from: '2026-07-01', to: '2026-07-31' });
  });

  it('ends December on the 31st without crossing into the next year', () => {
    expect(calendarMonth('2026-12-31')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(calendarMonth('2026-12-01')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('ends February on the 29th in a leap year and on the 28th in a common one', () => {
    expect(calendarMonth('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(calendarMonth('2028-02-29')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(calendarMonth('2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(calendarMonth('2100-02-10')).toEqual({ from: '2100-02-01', to: '2100-02-28' });
  });

  it('writes a year before 1000 with four digits', () => {
    expect(calendarMonth('0999-04-10')).toEqual({ from: '0999-04-01', to: '0999-04-30' });
  });
});

describe('weekdayOf', () => {
  it('numbers Sunday 0 to Saturday 6', () => {
    expect(weekdayOf('2026-09-13')).toBe(0);
    expect(weekdayOf('2026-09-19')).toBe(6);
    expect(weekdayOf('0001-01-01')).toBe(1);
  });
});

describe('makeDayRange', () => {
  it('keeps a range whose From is no later than its To, a one-day range included', () => {
    expect(makeDayRange({ from: '2026-06-01', to: '2026-06-30' })).toEqual(
      ok({ from: '2026-06-01', to: '2026-06-30' }),
    );
    expect(makeDayRange({ from: '2026-06-15', to: '2026-06-15' })).toEqual(
      ok({ from: '2026-06-15', to: '2026-06-15' }),
    );
  });

  it('refuses a range that ends before it starts, and says so', () => {
    expect(makeDayRange({ from: '2026-06-30', to: '2026-06-01' })).toEqual(
      err(
        domainError(
          'INVALID_INPUT',
          'A day range cannot end (2026-06-01) before it starts (2026-06-30).',
        ),
      ),
    );
  });

  it.each([
    ['a From that is no calendar day', '2026-02-30', '2026-03-31'],
    ['a To that is no calendar day', '2026-02-01', '2026-02-30'],
    ['a From that is not a day at all', 'June', '2026-06-30'],
    ['a To that is not a day at all', '2026-06-01', 'June'],
  ])('refuses %s', (_case, from, to) => {
    const range = makeDayRange({ from, to });

    expect(!range.ok && range.error.code).toBe('INVALID_INPUT');
  });
});
