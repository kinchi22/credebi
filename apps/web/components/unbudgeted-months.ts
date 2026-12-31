import { monthAfter, yearOf, type MonthRange } from '@repo/core/entries';

export type MonthWording = {
  readonly yearInEveryRange: boolean;
  readonly month: (month: string) => string;
  readonly monthOfYear: (month: string) => string;
  readonly span: (first: string, last: string) => string;
  readonly list: (soFar: string, next: string) => string;
  readonly more: (shown: string, months: number) => string;
};

export type WrittenMonthRanges = {
  readonly line: string;
  readonly listed: readonly string[];
};

const RANGES_WRITTEN_OUT = 3;

function consecutiveRanges(months: readonly string[]): readonly MonthRange[] {
  const ranges: MonthRange[] = [];
  for (const month of months) {
    const last = ranges.at(-1);
    if (last !== undefined && monthAfter(last.to, 1) === month) {
      ranges[ranges.length - 1] = { from: last.from, to: month };
    } else {
      ranges.push({ from: month, to: month });
    }
  }
  return ranges;
}

function rangeText({ from, to }: MonthRange, yearNamed: number | undefined, wording: MonthWording): string {
  const { yearInEveryRange, month, monthOfYear, span } = wording;
  const withinYear = yearOf(from) === yearOf(to);
  if (yearInEveryRange) {
    if (from === to) return monthOfYear(from);
    return span(withinYear ? month(from) : monthOfYear(from), monthOfYear(to));
  }
  const first = yearOf(from) === yearNamed ? month(from) : monthOfYear(from);
  if (from === to) return first;
  return span(first, withinYear ? month(to) : monthOfYear(to));
}

export function writtenMonthRanges(months: readonly string[], wording: MonthWording): WrittenMonthRanges {
  const ranges = consecutiveRanges(months);
  const written = ranges.map((range, index) => {
    const previous = ranges[index - 1];
    return rangeText(range, previous === undefined ? undefined : yearOf(previous.to), wording);
  });
  const shown = written
    .slice(0, RANGES_WRITTEN_OUT)
    .reduce((text, next) => (text === '' ? next : wording.list(text, next)), '');
  const next = ranges[RANGES_WRITTEN_OUT];
  return next === undefined
    ? { line: shown, listed: [] }
    : { line: wording.more(shown, months.length - months.indexOf(next.from)), listed: written };
}
