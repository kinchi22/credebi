import { describe, expect, it } from 'vitest';
import { type RepeatRule } from '@repo/contracts';
import { monthEndDiffers, occurrenceDay, scheduledDay } from './occurrence';

const monthly = (firstDay: string, over: Partial<RepeatRule> = {}): RepeatRule => ({
  every: 'month',
  firstDay,
  monthEnd: false,
  weekend: 'stay',
  ...over,
});

const yearly = (firstDay: string, over: Partial<RepeatRule> = {}): RepeatRule => ({
  ...monthly(firstDay, over),
  every: 'year',
});

const days = (rule: RepeatRule, turns: number): string[] =>
  Array.from({ length: turns }, (_, turn) => scheduledDay(rule, turn));

describe('scheduledDay', () => {
  it('takes the same day of each month, over a year boundary', () => {
    expect(days(monthly('2026-11-05'), 3)).toEqual(['2026-11-05', '2026-12-05', '2027-01-05']);
  });

  it('uses a shorter month\'s last day, and the first day\'s number again after it', () => {
    expect(days(monthly('2027-01-31'), 4)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('keeps to the last day of each month when the rule says so', () => {
    expect(days(monthly('2026-11-30', { monthEnd: true }), 3)).toEqual(['2026-11-30', '2026-12-31', '2027-01-31']);
  });

  it('keeps to the day number when the rule does not say the last day', () => {
    expect(days(monthly('2026-11-30'), 2)).toEqual(['2026-11-30', '2026-12-30']);
  });

  it('puts a yearly February 29 on February 28 in other years, and back in leap years', () => {
    expect(days(yearly('2028-02-29'), 5)).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ]);
  });

  it('keeps a yearly last day of February at the end of February when the rule says so', () => {
    expect(scheduledDay(yearly('2027-02-28', { monthEnd: true }), 1)).toBe('2028-02-29');
    expect(scheduledDay(yearly('2027-02-28'), 1)).toBe('2028-02-28');
  });

  it('answers a turn far away as it does a near one', () => {
    expect(scheduledDay(monthly('2026-01-15'), 12_000)).toBe('3026-01-15');
  });
});

describe('occurrenceDay', () => {
  it.each([
    ['stay', '2026-12-12', '2026-12-12'],
    ['before', '2026-12-12', '2026-12-11'],
    ['after', '2026-12-12', '2026-12-14'],
    ['before', '2026-12-13', '2026-12-11'],
    ['after', '2026-12-13', '2026-12-14'],
    ['before', '2026-12-10', '2026-12-10'],
    ['after', '2026-12-10', '2026-12-10'],
  ] as const)('with %s, puts %s on %s', (weekend, firstDay, expected) => {
    expect(occurrenceDay(monthly(firstDay, { weekend }), 0)).toBe(expected);
  });

  it.each([
    ['before', '2027-05-01', '2027-05-03'],
    ['before', '2026-11-01', '2026-11-02'],
    ['after', '2027-01-31', '2027-01-29'],
    ['after', '2027-02-27', '2027-02-26'],
  ] as const)('with %s, keeps %s inside its month at %s', (weekend, firstDay, expected) => {
    expect(occurrenceDay(monthly(firstDay, { weekend }), 0)).toBe(expected);
  });

  it('moves the Occurrence of the turn asked for', () => {
    expect(occurrenceDay(monthly('2026-11-12', { weekend: 'before' }), 1)).toBe('2026-12-11');
  });
});

describe('monthEndDiffers', () => {
  it.each([
    ['2026-11-30', true],
    ['2027-02-28', true],
    ['2028-02-29', true],
    ['2028-02-28', false],
    ['2027-01-31', false],
    ['2026-12-15', false],
    ['2026-11-29', false],
  ] as const)('is offered monthly for %s: %s', (firstDay, offered) => {
    expect(monthEndDiffers('month', firstDay)).toBe(offered);
  });

  it.each([
    ['2027-02-28', true],
    ['2028-02-28', false],
    ['2028-02-29', false],
    ['2026-11-30', false],
    ['2027-03-28', false],
  ] as const)('is offered yearly for %s: %s', (firstDay, offered) => {
    expect(monthEndDiffers('year', firstDay)).toBe(offered);
  });
});
