import { monthAfter, yearOf, type MonthRange } from '@repo/core/entries';

export type MonthWording = {
  readonly yearInEveryRange: boolean;
  readonly month: (month: string) => string;
  readonly monthOfYear: (month: string) => string;
  readonly span: (first: string, last: string) => string;
  readonly list: (soFar: string, next: string) => string;
};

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

export function monthRangesText(months: readonly string[], wording: MonthWording): string {
  const ranges = consecutiveRanges(months);
  return ranges
    .map((range, index) => {
      const previous = ranges[index - 1];
      return rangeText(range, previous === undefined ? undefined : yearOf(previous.to), wording);
    })
    .reduce((text, next) => (text === '' ? next : wording.list(text, next)), '');
}
