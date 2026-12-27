import { describe, expect, it, vi } from 'vitest';
import { type RepeatRule } from '@repo/contracts';
import { monthEndDiffers, scheduledDay, shownOccurrence } from './occurrence';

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

const shown = (rule: RepeatRule, latestDay: string | null): string => {
  const occurrence = shownOccurrence(rule, latestDay);
  return occurrence.ok ? occurrence.value : occurrence.error.code;
};

describe('the first Occurrence', () => {
  it.each([
    ['stay', '2026-12-12', '2026-12-12'],
    ['before', '2026-12-12', '2026-12-11'],
    ['after', '2026-12-12', '2026-12-14'],
    ['before', '2026-12-13', '2026-12-11'],
    ['after', '2026-12-13', '2026-12-14'],
    ['before', '2026-12-10', '2026-12-10'],
    ['after', '2026-12-10', '2026-12-10'],
  ] as const)('with %s, puts %s on %s', (weekend, firstDay, expected) => {
    expect(shown(monthly(firstDay, { weekend }), null)).toBe(expected);
  });

  it.each([
    ['before', '2027-05-01', '2027-05-03'],
    ['before', '2026-11-01', '2026-11-02'],
    ['after', '2027-01-31', '2027-01-29'],
    ['after', '2027-02-27', '2027-02-26'],
  ] as const)('with %s, keeps %s inside its month at %s', (weekend, firstDay, expected) => {
    expect(shown(monthly(firstDay, { weekend }), null)).toBe(expected);
  });
});

describe('shownOccurrence after a latest day', () => {
  it.each([
    ['none', null, '2026-11-05'],
    ['one of an earlier month', '2026-10-31', '2026-11-05'],
    ['one earlier in the month of the missed November', '2026-11-01', '2026-12-05'],
    ['November entered in December', '2026-11-30', '2026-12-05'],
    ['December entered alone', '2026-12-01', '2027-01-05'],
    ['one dated ahead', '2027-01-02', '2027-02-05'],
  ] as const)('shows the next month not reached, with %s', (_name, latestDay, expected) => {
    expect(shown(monthly('2026-11-05'), latestDay)).toBe(expected);
  });

  it.each([
    ['2025-12-31', '2026-03-02'],
    ['2026-12-09', '2027-03-02'],
    ['2026-01-01', '2027-03-02'],
  ] as const)('counts calendar years for a yearly rule: after %s, %s', (latestDay, expected) => {
    expect(shown(yearly('2026-03-02'), latestDay)).toBe(expected);
  });

  it('moves the next Occurrence off its weekend', () => {
    expect(shown(monthly('2026-11-12', { weekend: 'before' }), '2026-11-12')).toBe('2026-12-11');
  });

  it('answers an Entry and a first day far apart in no more calendar steps than near ones', () => {
    const rule = monthly('0001-01-15');
    const steps = vi.spyOn(Date.prototype, 'setUTCFullYear');

    expect(shown(rule, '9998-12-01')).toBe('9999-01-15');

    expect(steps.mock.calls.length).toBeLessThan(10);
    steps.mockRestore();
  });

  it.each([
    ['a monthly rule', monthly('2026-01-15'), '9999-12-01'],
    ['a yearly rule', yearly('2026-03-02'), '9999-01-01'],
    ['a first day in the last month', monthly('9999-12-15'), '9999-12-01'],
  ] as const)('refuses when no Occurrence is left before the calendar ends, for %s', (_name, rule, latestDay) => {
    expect(shown(rule, latestDay)).toBe('INVALID_INPUT');
  });

  it('says why it refuses', () => {
    const refused = shownOccurrence(monthly('2026-01-15'), '9999-12-01');

    expect(!refused.ok && refused.error.message).toBe('No Occurrence is left before the calendar ends.');
  });

  it('still answers the last Occurrence the calendar holds', () => {
    expect(shown(monthly('2026-01-31', { weekend: 'after' }), '9999-11-30')).toBe('9999-12-31');
    expect(shown(yearly('2026-12-31'), '9998-12-31')).toBe('9999-12-31');
  });
});

describe('posting the day shown', () => {
  const TURNS = 30;

  const firstDays = [
    '2026-01-01',
    '2026-01-31',
    '2026-02-28',
    '2026-11-30',
    '2026-12-31',
    '2027-05-01',
    '2028-02-28',
    '2028-02-29',
    '2028-12-30',
  ] as const;

  const rules: readonly RepeatRule[] = firstDays.flatMap((firstDay) =>
    (['month', 'year'] as const).flatMap((every) =>
      (['stay', 'before', 'after'] as const).flatMap((weekend) =>
        (monthEndDiffers(every, firstDay) ? [false, true] : [false]).map((monthEnd) => ({
          every,
          firstDay,
          monthEnd,
          weekend,
        })),
      ),
    ),
  );

  const periodOf = (every: RepeatRule['every'], day: string): string => day.slice(0, every === 'month' ? 7 : 4);

  it.each(rules)('leads to exactly the next Occurrence: $every from $firstDay, $weekend, month end $monthEnd', (rule) => {
    let latestDay: string | null = null;

    for (let turn = 0; turn < TURNS; turn += 1) {
      const day: string = shown(rule, latestDay);

      expect(periodOf(rule.every, day)).toBe(periodOf(rule.every, scheduledDay(rule, turn)));
      latestDay = day;
    }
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
