import { describe, expect, it } from 'vitest';
import {
  PRESET_FIELD,
  appliedPreset,
  currentPeriod,
  monthPreset,
  monthPresets,
  presetChoiceOf,
  presetParam,
  quarterPreset,
  quarterPresets,
  relativeMonthPresets,
  relativePresets,
  yearPreset,
  yearPresets,
  type PresetChoice,
  type RelativePreset,
} from './date-presets';

const TODAY = '2026-09-15';

describe('yearPresets', () => {
  it('offers every calendar year from ten back to five ahead, in order', () => {
    expect(yearPresets(TODAY).map((preset) => preset.year)).toEqual([
      2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031,
    ]);
  });

  it('runs each year from 1 January through 31 December', () => {
    const presets = yearPresets(TODAY);
    expect(presets[0]).toEqual({ year: 2016, range: { from: '2016-01-01', to: '2016-12-31' } });
    expect(presets.at(-1)).toEqual({ year: 2031, range: { from: '2031-01-01', to: '2031-12-31' } });
  });

  it('counts the years from the year of today, whatever day of it today is', () => {
    expect(yearPresets('2026-01-01')[0]?.year).toBe(2016);
    expect(yearPresets('2026-12-31').at(-1)?.year).toBe(2031);
  });

  it('writes a year before 1000 with four digits', () => {
    expect(yearPresets('1005-06-01')[0]).toEqual({ year: 995, range: { from: '0995-01-01', to: '0995-12-31' } });
  });
});

describe('quarterPresets', () => {
  it('lays the quarters out one row per year, from five years back to three ahead', () => {
    const rows = quarterPresets(TODAY);
    expect(rows.map((row) => row.year)).toEqual([2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029]);
    for (const row of rows) {
      expect(row.presets.map((preset) => [preset.year, preset.quarter])).toEqual([
        [row.year, 1],
        [row.year, 2],
        [row.year, 3],
        [row.year, 4],
      ]);
    }
  });

  it('runs each quarter from the first day of its first month through the last day of its third', () => {
    const row = quarterPresets(TODAY).find((candidate) => candidate.year === 2026);
    expect(row?.presets.map((preset) => preset.range)).toEqual([
      { from: '2026-01-01', to: '2026-03-31' },
      { from: '2026-04-01', to: '2026-06-30' },
      { from: '2026-07-01', to: '2026-09-30' },
      { from: '2026-10-01', to: '2026-12-31' },
    ]);
  });

  it('starts the first row on Q1 of the earliest year and ends the last on Q4 of the latest', () => {
    const rows = quarterPresets(TODAY);
    expect(rows[0]?.presets[0]?.range).toEqual({ from: '2021-01-01', to: '2021-03-31' });
    expect(rows.at(-1)?.presets.at(-1)?.range).toEqual({ from: '2029-10-01', to: '2029-12-31' });
  });
});

describe('monthPresets', () => {
  it('lays the months out one row per year, from three years back to two ahead', () => {
    const rows = monthPresets(TODAY);
    expect(rows.map((row) => row.year)).toEqual([2023, 2024, 2025, 2026, 2027, 2028]);
    for (const row of rows) {
      expect(row.presets.map((preset) => preset.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(row.presets.every((preset) => preset.year === row.year)).toBe(true);
    }
  });

  it('runs each month from its first day through its last', () => {
    const row = monthPresets(TODAY).find((candidate) => candidate.year === 2026);
    expect(row?.presets.map((preset) => preset.range)).toEqual([
      { from: '2026-01-01', to: '2026-01-31' },
      { from: '2026-02-01', to: '2026-02-28' },
      { from: '2026-03-01', to: '2026-03-31' },
      { from: '2026-04-01', to: '2026-04-30' },
      { from: '2026-05-01', to: '2026-05-31' },
      { from: '2026-06-01', to: '2026-06-30' },
      { from: '2026-07-01', to: '2026-07-31' },
      { from: '2026-08-01', to: '2026-08-31' },
      { from: '2026-09-01', to: '2026-09-30' },
      { from: '2026-10-01', to: '2026-10-31' },
      { from: '2026-11-01', to: '2026-11-30' },
      { from: '2026-12-01', to: '2026-12-31' },
    ]);
  });

  it('ends a leap February on the 29th', () => {
    const row = monthPresets(TODAY).find((candidate) => candidate.year === 2028);
    expect(row?.presets[1]?.range).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('starts the first row in January of the earliest year and ends the last in December of the latest', () => {
    const rows = monthPresets(TODAY);
    expect(rows[0]?.presets[0]?.range).toEqual({ from: '2023-01-01', to: '2023-01-31' });
    expect(rows.at(-1)?.presets.at(-1)?.range).toEqual({ from: '2028-12-01', to: '2028-12-31' });
  });
});

const named = (presets: readonly RelativePreset[]): string[] =>
  presets.map((preset) => `${preset.direction} ${String(preset.months)}`);

const rangeOf = (today: string, direction: RelativePreset['direction'], months: number) =>
  relativePresets(today).find((preset) => preset.direction === direction && preset.months === months)?.range;

describe('relativePresets', () => {
  it('offers the last, the next and either side of 1, 3, 6, 12, 24 and 36 months, a row of last, around and next for each length', () => {
    expect(named(relativePresets(TODAY))).toEqual([
      'last 1',
      'around 1',
      'next 1',
      'last 3',
      'around 3',
      'next 3',
      'last 6',
      'around 6',
      'next 6',
      'last 12',
      'around 12',
      'next 12',
      'last 24',
      'around 24',
      'next 24',
      'last 36',
      'around 36',
      'next 36',
    ]);
  });

  it('runs the last months from the day after the same day that many months back, through today', () => {
    expect(rangeOf(TODAY, 'last', 1)).toEqual({ from: '2026-08-16', to: '2026-09-15' });
    expect(rangeOf(TODAY, 'last', 3)).toEqual({ from: '2026-06-16', to: '2026-09-15' });
    expect(rangeOf(TODAY, 'last', 6)).toEqual({ from: '2026-03-16', to: '2026-09-15' });
    expect(rangeOf(TODAY, 'last', 12)).toEqual({ from: '2025-09-16', to: '2026-09-15' });
    expect(rangeOf(TODAY, 'last', 24)).toEqual({ from: '2024-09-16', to: '2026-09-15' });
    expect(rangeOf(TODAY, 'last', 36)).toEqual({ from: '2023-09-16', to: '2026-09-15' });
  });

  it('runs the next months from today through the day before the same day that many months ahead', () => {
    expect(rangeOf(TODAY, 'next', 1)).toEqual({ from: '2026-09-15', to: '2026-10-14' });
    expect(rangeOf(TODAY, 'next', 3)).toEqual({ from: '2026-09-15', to: '2026-12-14' });
    expect(rangeOf(TODAY, 'next', 6)).toEqual({ from: '2026-09-15', to: '2027-03-14' });
    expect(rangeOf(TODAY, 'next', 12)).toEqual({ from: '2026-09-15', to: '2027-09-14' });
    expect(rangeOf(TODAY, 'next', 24)).toEqual({ from: '2026-09-15', to: '2028-09-14' });
    expect(rangeOf(TODAY, 'next', 36)).toEqual({ from: '2026-09-15', to: '2029-09-14' });
  });

  it('runs either side from the start of the last months through the end of the next', () => {
    expect(rangeOf(TODAY, 'around', 1)).toEqual({ from: '2026-08-16', to: '2026-10-14' });
    expect(rangeOf(TODAY, 'around', 3)).toEqual({ from: '2026-06-16', to: '2026-12-14' });
    expect(rangeOf(TODAY, 'around', 6)).toEqual({ from: '2026-03-16', to: '2027-03-14' });
    expect(rangeOf(TODAY, 'around', 12)).toEqual({ from: '2025-09-16', to: '2027-09-14' });
    expect(rangeOf(TODAY, 'around', 24)).toEqual({ from: '2024-09-16', to: '2028-09-14' });
    expect(rangeOf(TODAY, 'around', 36)).toEqual({ from: '2023-09-16', to: '2029-09-14' });
  });

  it('takes the last day of a month back that has no such day before adding one', () => {
    expect(rangeOf('2026-05-31', 'last', 3)).toEqual({ from: '2026-03-01', to: '2026-05-31' });
    expect(rangeOf('2024-08-31', 'last', 6)).toEqual({ from: '2024-03-01', to: '2024-08-31' });
    expect(rangeOf('2025-03-31', 'last', 1)).toEqual({ from: '2025-03-01', to: '2025-03-31' });
  });

  it('takes the last day of a month ahead that has no such day before taking one away', () => {
    expect(rangeOf('2026-01-31', 'next', 1)).toEqual({ from: '2026-01-31', to: '2026-02-27' });
    expect(rangeOf('2027-01-31', 'next', 1)).toEqual({ from: '2027-01-31', to: '2027-02-27' });
    expect(rangeOf('2028-01-31', 'next', 1)).toEqual({ from: '2028-01-31', to: '2028-02-28' });
    expect(rangeOf('2026-08-31', 'next', 3)).toEqual({ from: '2026-08-31', to: '2026-11-29' });
    expect(rangeOf('2026-03-31', 'around', 1)).toEqual({ from: '2026-03-01', to: '2026-04-29' });
  });

  it('keeps the day a month ahead has, at the end of a long month', () => {
    expect(rangeOf('2026-07-31', 'next', 1)).toEqual({ from: '2026-07-31', to: '2026-08-30' });
    expect(rangeOf('2026-12-31', 'next', 1)).toEqual({ from: '2026-12-31', to: '2027-01-30' });
  });

  it('crosses the turn of the year in both directions', () => {
    expect(rangeOf('2026-01-15', 'last', 3)).toEqual({ from: '2025-10-16', to: '2026-01-15' });
    expect(rangeOf('2026-11-15', 'next', 3)).toEqual({ from: '2026-11-15', to: '2027-02-14' });
  });

  it('starts on the second of the month when today is the first and the months are back', () => {
    expect(rangeOf('2026-03-01', 'last', 1)).toEqual({ from: '2026-02-02', to: '2026-03-01' });
  });

  it('ends on the last day of the month before when today is the first and the months are ahead', () => {
    expect(rangeOf('2026-03-01', 'next', 1)).toEqual({ from: '2026-03-01', to: '2026-03-31' });
  });
});

const wholeMonthsOf = (today: string, direction: RelativePreset['direction'], months: number) =>
  relativeMonthPresets(today).find((preset) => preset.direction === direction && preset.months === months)?.range;

describe('relativeMonthPresets', () => {
  it('offers the last, the next and either side of 3, 6, 12, 24 and 36 months, a row of last, around and next for each length', () => {
    expect(named(relativeMonthPresets(TODAY))).toEqual([
      'last 3',
      'around 3',
      'next 3',
      'last 6',
      'around 6',
      'next 6',
      'last 12',
      'around 12',
      'next 12',
      'last 24',
      'around 24',
      'next 24',
      'last 36',
      'around 36',
      'next 36',
    ]);
  });

  it('runs the last months through the end of the current month, the current month counted among them', () => {
    expect(wholeMonthsOf(TODAY, 'last', 3)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
    expect(wholeMonthsOf(TODAY, 'last', 12)).toEqual({ from: '2025-10-01', to: '2026-09-30' });
    expect(wholeMonthsOf(TODAY, 'last', 36)).toEqual({ from: '2023-10-01', to: '2026-09-30' });
  });

  it('runs the next months from the start of the current month, the current month counted among them', () => {
    expect(wholeMonthsOf(TODAY, 'next', 3)).toEqual({ from: '2026-09-01', to: '2026-11-30' });
    expect(wholeMonthsOf(TODAY, 'next', 6)).toEqual({ from: '2026-09-01', to: '2027-02-28' });
    expect(wholeMonthsOf(TODAY, 'next', 36)).toEqual({ from: '2026-09-01', to: '2029-08-31' });
  });

  it('runs either side that many months before the current month through that many after it', () => {
    expect(wholeMonthsOf(TODAY, 'around', 3)).toEqual({ from: '2026-06-01', to: '2026-12-31' });
    expect(wholeMonthsOf(TODAY, 'around', 24)).toEqual({ from: '2024-09-01', to: '2028-09-30' });
  });

  it('takes the same months whatever day of the current month today is', () => {
    expect(wholeMonthsOf('2026-09-01', 'last', 6)).toEqual(wholeMonthsOf('2026-09-30', 'last', 6));
    expect(wholeMonthsOf('2026-09-01', 'around', 6)).toEqual({ from: '2026-03-01', to: '2027-03-31' });
  });

  it('crosses the turn of the year in both directions', () => {
    expect(wholeMonthsOf('2026-01-15', 'last', 3)).toEqual({ from: '2025-11-01', to: '2026-01-31' });
    expect(wholeMonthsOf('2026-12-15', 'next', 3)).toEqual({ from: '2026-12-01', to: '2027-02-28' });
  });
});

describe('currentPeriod', () => {
  it('names the year, the quarter and the month that hold today', () => {
    expect(currentPeriod(TODAY)).toEqual({ year: 2026, quarter: 3, month: 9 });
  });

  it('puts each month into its quarter', () => {
    const quarters = Array.from({ length: 12 }, (_, index) =>
      currentPeriod(`2026-${String(index + 1).padStart(2, '0')}-10`).quarter,
    );
    expect(quarters).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
  });

  it('holds the first and the last day of the year in the year they belong to', () => {
    expect(currentPeriod('2026-01-01')).toEqual({ year: 2026, quarter: 1, month: 1 });
    expect(currentPeriod('2026-12-31')).toEqual({ year: 2026, quarter: 4, month: 12 });
  });

  it('is a choice each family offers, and the one whose range holds today', () => {
    const period = currentPeriod(TODAY);
    const year = yearPresets(TODAY).find((preset) => preset.year === period.year);
    const quarter = quarterPresets(TODAY)
      .flatMap((row) => row.presets)
      .find((preset) => preset.year === period.year && preset.quarter === period.quarter);
    const month = monthPresets(TODAY)
      .flatMap((row) => row.presets)
      .find((preset) => preset.year === period.year && preset.month === period.month);
    expect([year?.range, quarter?.range, month?.range]).toEqual([
      { from: '2026-01-01', to: '2026-12-31' },
      { from: '2026-07-01', to: '2026-09-30' },
      { from: '2026-09-01', to: '2026-09-30' },
    ]);
  });
});

describe('yearPreset, quarterPreset and monthPreset', () => {
  it('cover the first year', () => {
    expect(yearPreset(1).range).toEqual({ from: '0001-01-01', to: '0001-12-31' });
    expect(quarterPreset(1, 1).range).toEqual({ from: '0001-01-01', to: '0001-03-31' });
    expect(monthPreset(1, 1).range).toEqual({ from: '0001-01-01', to: '0001-01-31' });
  });

  it('cover the last quarter and month of the first year', () => {
    expect(quarterPreset(1, 4).range).toEqual({ from: '0001-10-01', to: '0001-12-31' });
    expect(monthPreset(1, 12).range).toEqual({ from: '0001-12-01', to: '0001-12-31' });
  });

  it('write a two-digit year with four digits', () => {
    expect(yearPreset(99).range).toEqual({ from: '0099-01-01', to: '0099-12-31' });
    expect(quarterPreset(99, 2).range).toEqual({ from: '0099-04-01', to: '0099-06-30' });
    expect(monthPreset(99, 2).range).toEqual({ from: '0099-02-01', to: '0099-02-28' });
  });

  it('cover the last year', () => {
    expect(yearPreset(9999).range).toEqual({ from: '9999-01-01', to: '9999-12-31' });
    expect(quarterPreset(9999, 4)).toEqual({
      year: 9999,
      quarter: 4,
      range: { from: '9999-10-01', to: '9999-12-31' },
    });
    expect(monthPreset(9999, 12)).toEqual({
      year: 9999,
      month: 12,
      range: { from: '9999-12-01', to: '9999-12-31' },
    });
  });

  it('cover the year of today, a leap February included', () => {
    expect(yearPreset(2024).range).toEqual({ from: '2024-01-01', to: '2024-12-31' });
    expect(quarterPreset(2024, 1).range).toEqual({ from: '2024-01-01', to: '2024-03-31' });
    expect(quarterPreset(2026, 3).range).toEqual({ from: '2026-07-01', to: '2026-09-30' });
    expect(monthPreset(2024, 2).range).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(monthPreset(2026, 2).range).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});

describe('appliedPreset', () => {
  const lastTwelve: PresetChoice = { kind: 'relative', direction: 'last', months: 12 };

  it('names the chosen preset while its range for today equals the shown range', () => {
    expect(appliedPreset({ from: '2025-09-16', to: '2026-09-15' }, TODAY, 'day', lastTwelve)).toEqual(lastTwelve);
    const month: PresetChoice = { kind: 'month', year: 2026, month: 9 };
    expect(appliedPreset({ from: '2026-09-01', to: '2026-09-30' }, TODAY, 'day', month)).toEqual(month);
  });

  it('prefers the chosen relative preset over a calendar one with the same range', () => {
    const range = { from: '2025-01-01', to: '2025-12-31' };
    const chosen: PresetChoice = { kind: 'relative', direction: 'last', months: 12 };
    expect(appliedPreset(range, '2025-12-31', 'day', chosen)).toEqual(chosen);
    expect(appliedPreset(range, '2025-12-31', 'day')).toEqual({ kind: 'year', year: 2025 });
  });

  it('prefers the calendar preset on a tie with a relative one and no chosen preset', () => {
    expect(appliedPreset({ from: '2025-01-01', to: '2025-12-31' }, '2025-12-15', 'month', undefined)).toEqual({
      kind: 'year',
      year: 2025,
    });
    expect(appliedPreset({ from: '2026-07-01', to: '2026-09-30' }, TODAY, 'month')).toEqual({
      kind: 'quarter',
      year: 2026,
      quarter: 3,
    });
    expect(appliedPreset({ from: '2026-09-01', to: '2026-09-30' }, TODAY, 'day')).toEqual({
      kind: 'month',
      year: 2026,
      month: 9,
    });
  });

  it('names a relative preset when no calendar one matches and none is chosen', () => {
    expect(appliedPreset({ from: '2025-09-16', to: '2026-09-15' }, TODAY, 'day')).toEqual(lastTwelve);
    expect(appliedPreset({ from: '2025-10-01', to: '2026-09-30' }, TODAY, 'month')).toEqual(lastTwelve);
  });

  it('names nothing for a stale chosen preset with no other match', () => {
    expect(appliedPreset({ from: '2025-09-16', to: '2026-09-14' }, TODAY, 'day', lastTwelve)).toBeUndefined();
  });

  it('falls back to another match when the chosen preset is stale', () => {
    expect(
      appliedPreset({ from: '2026-09-01', to: '2026-09-30' }, TODAY, 'day', lastTwelve),
    ).toEqual({ kind: 'month', year: 2026, month: 9 });
  });

  it('names the matching preset, not the chosen one, when the chosen direction differs', () => {
    const nextTwelve: PresetChoice = { kind: 'relative', direction: 'next', months: 12 };
    expect(appliedPreset({ from: '2025-09-16', to: '2026-09-15' }, TODAY, 'day', nextTwelve)).toEqual(lastTwelve);
  });

  it('ignores a chosen preset that names no Date preset', () => {
    const shown = { from: '2026-09-01', to: '2026-09-30' };
    const month = { kind: 'month', year: 2026, month: 9 } as const;
    const calendar = { kind: 'month', year: 2026, month: 9 };
    expect(appliedPreset(shown, TODAY, 'day', { ...month, month: 13 })).toEqual(calendar);
    expect(appliedPreset({ from: '2027-01-01', to: '2027-01-31' }, TODAY, 'day', { kind: 'month', year: 2026, month: 13 })).toEqual({
      kind: 'month',
      year: 2027,
      month: 1,
    });
    expect(
      appliedPreset({ from: '2026-10-01', to: '2026-12-31' }, TODAY, 'day', {
        kind: 'quarter',
        year: 2026,
        quarter: 5 as 4,
      }),
    ).toEqual({ kind: 'quarter', year: 2026, quarter: 4 });
    expect(appliedPreset({ from: '0000-01-01', to: '0000-01-31' }, TODAY, 'day', { kind: 'month', year: 0, month: 1 })).toBeUndefined();
    expect(appliedPreset({ from: '0000-01-01', to: '0000-03-31' }, TODAY, 'day', { kind: 'quarter', year: 0, quarter: 1 })).toBeUndefined();
    expect(appliedPreset({ from: '0000-01-01', to: '0000-12-31' }, TODAY, 'day', { kind: 'year', year: 0 })).toBeUndefined();
    expect(appliedPreset({ from: '2026-01-01', to: '2026-01-31' }, TODAY, 'day', { kind: 'month', year: 2026, month: 0 })).toEqual({
      kind: 'month',
      year: 2026,
      month: 1,
    });
  });

  it('keeps a chosen preset at the first and the last valid year, quarter and month', () => {
    const chosen: [PresetChoice, { from: string; to: string }][] = [
      [{ kind: 'year', year: 1 }, yearPreset(1).range],
      [{ kind: 'year', year: 9999 }, yearPreset(9999).range],
      [{ kind: 'quarter', year: 1, quarter: 1 }, quarterPreset(1, 1).range],
      [{ kind: 'quarter', year: 9999, quarter: 4 }, quarterPreset(9999, 4).range],
      [{ kind: 'month', year: 1, month: 1 }, monthPreset(1, 1).range],
      [{ kind: 'month', year: 9999, month: 12 }, monthPreset(9999, 12).range],
    ];
    for (const [choice, shown] of chosen) {
      expect(appliedPreset(shown, TODAY, 'day', choice)).toEqual(choice);
    }
  });

  it('names nothing for a custom range', () => {
    expect(appliedPreset({ from: '2026-09-02', to: '2026-09-20' }, TODAY, 'day')).toBeUndefined();
    expect(appliedPreset({ from: '2026-09-01', to: '2026-12-31' }, TODAY, 'month')).toBeUndefined();
  });

  it('names nothing for a chosen relative preset the granularity does not offer', () => {
    const oneMonth: PresetChoice = { kind: 'relative', direction: 'last', months: 1 };
    expect(appliedPreset({ from: '2026-09-01', to: '2026-09-15' }, TODAY, 'month', oneMonth)).toBeUndefined();
  });

  it('matches calendar presets in the first and the last year', () => {
    expect(appliedPreset({ from: '0001-01-01', to: '0001-12-31' }, TODAY, 'day')).toEqual({ kind: 'year', year: 1 });
    expect(appliedPreset({ from: '9999-10-01', to: '9999-12-31' }, TODAY, 'day')).toEqual({
      kind: 'quarter',
      year: 9999,
      quarter: 4,
    });
  });
});

describe('presetParam and presetChoiceOf', () => {
  it('is carried in the search parameter named preset', () => {
    expect(PRESET_FIELD).toBe('preset');
  });

  const choices: readonly PresetChoice[] = [
    { kind: 'year', year: 2026 },
    { kind: 'year', year: 1 },
    { kind: 'quarter', year: 2026, quarter: 2 },
    { kind: 'month', year: 9999, month: 12 },
    { kind: 'relative', direction: 'last', months: 6 },
    { kind: 'relative', direction: 'around', months: 36 },
    { kind: 'relative', direction: 'next', months: 1 },
  ];

  it('reads back every choice it wrote', () => {
    for (const choice of choices) {
      expect(presetChoiceOf(presetParam(choice))).toEqual(choice);
    }
  });

  it('writes each choice as a distinct value naming its category and choice', () => {
    expect(choices.map(presetParam)).toEqual([
      'year:2026',
      'year:1',
      'quarter:2026:2',
      'month:9999:12',
      'relative:last:6',
      'relative:around:36',
      'relative:next:1',
    ]);
  });

  it('reads nothing from a missing or malformed value', () => {
    for (const value of [
      undefined,
      null,
      '',
      'not-a-preset',
      'year',
      'year:',
      'year:0',
      'year:10000',
      'year:2026.5',
      'year:2026:1',
      'year: 2026',
      'quarter:2026:5',
      'quarter:2026:0',
      'quarter:2026',
      'month:2026:13',
      'month:2026:0',
      'relative:sideways:6',
      'relative:last:0',
      'relative:last:-3',
      'relative:last:six',
      'relative:last',
      'relative:last:6:1',
      'Year:2026',
      'week:2026:6',
      'relative:last:6x',
      'relative:last:x6',
      'relative:last:06',
      'relative:last:12.5',
      'year:20260',
      'day:2026',
    ]) {
      expect(presetChoiceOf(value)).toBeUndefined();
    }
  });
});
