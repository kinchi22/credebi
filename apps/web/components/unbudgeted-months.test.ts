import { describe, expect, it } from 'vitest';
import { monthRangesText, type MonthWording } from './unbudgeted-months';

const wording = (yearInEveryRange: boolean): MonthWording => ({
  yearInEveryRange,
  month: (month) => month.slice(5),
  monthOfYear: (month) => month.replace('-', '.'),
  span: (first, last) => `${first}~${last}`,
  list: (soFar, next) => `${soFar}, ${next}`,
});

const inEveryRange = (months: readonly string[]): string => monthRangesText(months, wording(true));
const onChange = (months: readonly string[]): string => monthRangesText(months, wording(false));

describe('monthRangesText', () => {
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
});
