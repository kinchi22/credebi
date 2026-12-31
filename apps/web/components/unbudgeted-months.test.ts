import { describe, expect, it } from 'vitest';
import { writtenMonthRanges, type MonthWording, type WrittenMonthRanges } from './unbudgeted-months';

const wording = (yearInEveryRange: boolean): MonthWording => ({
  yearInEveryRange,
  month: (month) => month.slice(5),
  monthOfYear: (month) => month.replace('-', '.'),
  span: (first, last) => `${first}~${last}`,
  list: (soFar, next) => `${soFar}, ${next}`,
  more: (shown, count) => `${shown} +${String(count)}`,
});

const written = (months: readonly string[], yearInEveryRange: boolean): WrittenMonthRanges =>
  writtenMonthRanges(months, wording(yearInEveryRange));
const inEveryRange = (months: readonly string[]): string => written(months, true).line;
const onChange = (months: readonly string[]): string => written(months, false).line;

describe('writtenMonthRanges', () => {
  it('writes nothing for no month', () => {
    expect(inEveryRange([])).toBe('');
  });

  it('joins consecutive months into one range, a year end included', () => {
    expect(inEveryRange(['2025-11', '2025-12', '2026-01', '2026-03'])).toBe('2025.11~2026.01, 2026.03');
  });

  it('keeps apart the same month of two years', () => {
    expect(inEveryRange(['2025-05', '2026-05'])).toBe('2025.05, 2026.05');
  });

  it('names the year once at the end of each range within a year, when every range names it', () => {
    expect(inEveryRange(['2026-01', '2026-02', '2026-03', '2026-05', '2026-07', '2026-08'])).toBe(
      '01~2026.03, 2026.05, 07~2026.08',
    );
  });

  it('names a year only where it differs from the year named last', () => {
    expect(onChange(['2027-01', '2027-02', '2027-03', '2027-05'])).toBe('2027.01~03, 05');
    expect(onChange(['2029-12', '2030-02'])).toBe('2029.12, 2030.02');
  });

  it('names both years of a range across years, and then neither again', () => {
    expect(onChange(['2025-11', '2025-12', '2026-01', '2026-02', '2026-05'])).toBe('2025.11~2026.02, 05');
  });

  it('leaves out the year a range across years starts in when it was just named', () => {
    expect(onChange(['2025-03', '2025-11', '2025-12', '2026-01'])).toBe('2025.03, 11~2026.01');
  });

  it('writes out three ranges, however many months they hold, and lists none apart', () => {
    expect(written(['2026-01', '2026-02', '2026-03', '2026-05', '2026-07', '2026-08'], true).listed).toEqual([]);
  });

  it('writes the first three of more ranges and counts the months, not the ranges, left out', () => {
    const months = ['2026-01', '2026-02', '2026-04', '2026-06', '2026-08', '2026-09', '2026-10'];

    expect(inEveryRange(months)).toBe('01~2026.02, 2026.04, 2026.06 +3');
  });

  it('counts a single month left out', () => {
    expect(inEveryRange(['2026-01', '2026-03', '2026-05', '2026-07'])).toBe('2026.01, 2026.03, 2026.05 +1');
  });

  it('lists every range of a shortened line, naming years as the line does', () => {
    const months = ['2025-11', '2026-01', '2026-03', '2026-05', '2026-06', '2027-01'];

    expect(written(months, false)).toEqual({
      line: '2025.11, 2026.01, 03 +3',
      listed: ['2025.11', '2026.01', '03', '05~06', '2027.01'],
    });
    expect(written(months, true).listed).toEqual(['2025.11', '2026.01', '2026.03', '05~2026.06', '2027.01']);
  });
});
