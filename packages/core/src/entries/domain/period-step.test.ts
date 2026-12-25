import { describe, expect, it } from 'vitest';
import { STEP_BY_DAYS, STEP_FIELD, periodStep, type PeriodDirection } from './period-step';
import { type DayRange } from './search-range';

const range = (from: string, to: string): DayRange => ({ from, to });

const dayStep = (shown: DayRange, direction: PeriodDirection) => periodStep({ range: shown, byDays: false }, 'day', direction)?.range;

const monthStep = (shown: DayRange, direction: PeriodDirection) => periodStep({ range: shown, byDays: false }, 'month', direction)?.range;

function stepped(shown: DayRange, direction: PeriodDirection, times: number): DayRange {
  let current = shown;
  for (let step = 0; step < times; step += 1) {
    current = dayStep(current, direction) ?? range('', '');
  }
  return current;
}

describe('periodStep over days', () => {
  it.each([
    [range('2026-12-01', '2026-12-31'), range('2026-11-01', '2026-11-30'), range('2027-01-01', '2027-01-31')],
    [range('2026-10-01', '2026-12-31'), range('2026-07-01', '2026-09-30'), range('2027-01-01', '2027-03-31')],
    [range('2026-01-01', '2026-12-31'), range('2025-01-01', '2025-12-31'), range('2027-01-01', '2027-12-31')],
    [range('2028-02-01', '2028-02-29'), range('2028-01-01', '2028-01-31'), range('2028-03-01', '2028-03-31')],
    [range('2026-11-26', '2026-12-25'), range('2026-10-26', '2026-11-25'), range('2026-12-26', '2027-01-25')],
    [range('2026-12-01', '2026-12-15'), range('2026-11-16', '2026-11-30'), range('2026-12-16', '2026-12-30')],
    [range('2028-02-01', '2028-02-28'), range('2028-01-04', '2028-01-31'), range('2028-02-29', '2028-03-27')],
    [range('2026-11-30', '2026-12-29'), range('2026-10-31', '2026-11-29'), range('2026-12-30', '2027-01-28')],
    [range('2026-12-25', '2026-12-25'), range('2026-12-24', '2026-12-24'), range('2026-12-26', '2026-12-26')],
  ])('moves %o to the period before it and the period after it', (shown, previous, next) => {
    expect(dayStep(shown, 'previous')).toEqual(previous);
    expect(dayStep(shown, 'next')).toEqual(next);
  });

  it('moves a range from day 28 to day 27 by its months', () => {
    expect(dayStep(range('2027-01-28', '2027-02-27'), 'next')).toEqual(range('2027-02-28', '2027-03-27'));
    expect(dayStep(range('2027-01-28', '2027-02-27'), 'previous')).toEqual(range('2026-12-28', '2027-01-27'));
  });

  it.each([
    [range('2027-01-29', '2027-02-28'), range('2027-03-01', '2027-03-31')],
    [range('2026-11-30', '2026-12-29'), range('2026-12-30', '2027-01-28')],
    [range('2026-12-31', '2027-01-30'), range('2027-01-31', '2027-03-02')],
  ])('moves %o, which starts after day 28, by the days it holds', (shown, next) => {
    expect(dayStep(shown, 'next')).toEqual(next);
  });

  it('moves a range that stops short of the day before its first day by the days it holds', () => {
    expect(dayStep(range('2026-03-05', '2026-04-03'), 'next')).toEqual(range('2026-04-04', '2026-05-03'));
  });

  it('counts the leap day of a range moved by days', () => {
    expect(dayStep(range('2028-02-28', '2028-03-01'), 'next')).toEqual(range('2028-03-02', '2028-03-04'));
  });

  it('keeps a February that ends a leap year range whole', () => {
    expect(dayStep(range('2027-03-01', '2028-02-29'), 'previous')).toEqual(range('2026-03-01', '2027-02-28'));
  });

  it.each([
    range('2026-12-01', '2026-12-31'),
    range('2026-11-26', '2026-12-25'),
    range('2026-12-28', '2027-03-27'),
    range('2026-12-01', '2026-12-15'),
    range('2026-12-25', '2026-12-25'),
  ])('returns to %o after as many steps back as forward', (shown) => {
    expect(stepped(stepped(shown, 'next', 40), 'previous', 40)).toEqual(shown);
    expect(stepped(stepped(shown, 'previous', 40), 'next', 40)).toEqual(shown);
  });

  it.each([
    [range('0001-01-01', '0001-01-31'), 'previous'],
    [range('0001-01-05', '0001-01-14'), 'previous'],
    [range('9999-12-01', '9999-12-31'), 'next'],
    [range('9999-12-20', '9999-12-29'), 'next'],
  ] as const)('has nowhere to take %o going %s', (shown, direction) => {
    expect(dayStep(shown, direction)).toBeUndefined();
  });

  it('reaches the first and last days of the calendar', () => {
    expect(dayStep(range('0001-02-01', '0001-02-28'), 'previous')).toEqual(range('0001-01-01', '0001-01-31'));
    expect(dayStep(range('9999-11-01', '9999-11-30'), 'next')).toEqual(range('9999-12-01', '9999-12-31'));
    expect(dayStep(range('9999-12-31', '9999-12-31'), 'previous')).toEqual(range('9999-12-30', '9999-12-30'));
  });

  it.each([
    range('', '2026-12-31'),
    range('2026-12-01', ''),
    range('2026-02-30', '2026-03-31'),
    range('2026-06-01', '2026-05-31'),
  ])('has nowhere to take %o, which is no range', (shown) => {
    expect(dayStep(shown, 'previous')).toBeUndefined();
    expect(dayStep(shown, 'next')).toBeUndefined();
  });
});

describe('periodStep stepping by days', () => {
  it('is written in the query as step=days', () => {
    expect([STEP_FIELD, STEP_BY_DAYS]).toEqual(['step', 'days']);
  });

  const landing = range('2026-11-01', '2026-11-30');

  it('says a range that is not whole months moved by days', () => {
    expect(periodStep({ range: range('2026-10-02', '2026-10-31'), byDays: false }, 'day', 'next')).toEqual({
      range: landing,
      byDays: true,
    });
  });

  it('says a range of whole months moved by months', () => {
    expect(periodStep({ range: landing, byDays: false }, 'day', 'next')).toEqual({
      range: range('2026-12-01', '2026-12-31'),
      byDays: false,
    });
  });

  it('keeps moving a range that looks like a whole month by days once it is stepping by days', () => {
    expect(periodStep({ range: landing, byDays: true }, 'day', 'previous')).toEqual({
      range: range('2026-10-02', '2026-10-31'),
      byDays: true,
    });
    expect(periodStep({ range: landing, byDays: true }, 'day', 'next')).toEqual({
      range: range('2026-12-01', '2026-12-30'),
      byDays: true,
    });
  });

  it('returns to the first range after stepping through ranges that look like whole months', () => {
    const first = range('2026-10-02', '2026-10-31');
    let current = { range: first, byDays: false };
    for (const direction of ['next', 'next', 'next', 'previous', 'previous', 'previous'] as const) {
      current = periodStep(current, 'day', direction) ?? current;
    }

    expect(current.range).toEqual(first);
  });

  it('moves a range of months by its months and never by days', () => {
    expect(periodStep({ range: range('2026-10', '2026-12'), byDays: true }, 'month', 'next')).toEqual({
      range: range('2027-01', '2027-03'),
      byDays: false,
    });
  });
});

describe('periodStep over months', () => {
  it.each([
    [range('2026-10', '2026-12'), range('2026-07', '2026-09'), range('2027-01', '2027-03')],
    [range('2026-12', '2027-01'), range('2026-10', '2026-11'), range('2027-02', '2027-03')],
    [range('2026-12', '2026-12'), range('2026-11', '2026-11'), range('2027-01', '2027-01')],
  ])('moves %o by the months it holds', (shown, previous, next) => {
    expect(monthStep(shown, 'previous')).toEqual(previous);
    expect(monthStep(shown, 'next')).toEqual(next);
  });

  it.each([
    [range('0001-01', '0001-03'), 'previous'],
    [range('9999-10', '9999-12'), 'next'],
    [range('2026-07', '2026-06'), 'next'],
    [range('', '2026-06'), 'next'],
  ] as const)('has nowhere to take %o going %s', (shown, direction) => {
    expect(monthStep(shown, direction)).toBeUndefined();
  });
});
