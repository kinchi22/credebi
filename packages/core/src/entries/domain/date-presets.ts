import { calendarYearSchema } from '@repo/contracts';
import {
  firstDayOfLastMonths,
  lastDayOfNextMonths,
  monthOf,
  monthsRange,
  yearOf,
  type DayRange,
} from './search-range';

export type Quarter = 1 | 2 | 3 | 4;

export type YearPreset = {
  readonly year: number;
  readonly range: DayRange;
};

export type QuarterPreset = YearPreset & {
  readonly quarter: Quarter;
};

export type MonthPreset = YearPreset & {
  readonly month: number;
};

export type PresetRow<Preset> = {
  readonly year: number;
  readonly presets: readonly Preset[];
};

export type RelativeDirection = 'last' | 'next' | 'around';

export type RelativePreset = {
  readonly direction: RelativeDirection;
  readonly months: number;
  readonly range: DayRange;
};

export type CurrentPeriod = {
  readonly year: number;
  readonly quarter: Quarter;
  readonly month: number;
};

type Span = {
  readonly back: number;
  readonly ahead: number;
};

const YEAR_SPAN: Span = { back: 10, ahead: 5 };
const QUARTER_SPAN: Span = { back: 5, ahead: 3 };
const MONTH_SPAN: Span = { back: 3, ahead: 2 };

const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];
const MONTHS_IN_A_QUARTER = 3;
const MONTHS_IN_A_YEAR = 12;

const RELATIVE_LENGTHS: readonly number[] = [1, 3, 6, 12, 24, 36];

const RELATIVE_MONTH_COUNTS: readonly number[] = [3, 6, 12, 24, 36];

export const RELATIVE_DIRECTIONS: readonly RelativeDirection[] = ['last', 'around', 'next'];

function yearsAround(today: string, span: Span): number[] {
  const first = yearOf(today) - span.back;
  return Array.from({ length: span.back + span.ahead + 1 }, (_, offset) => first + offset);
}

export function yearPreset(year: number): YearPreset {
  return { year, range: monthsRange(year, 0, MONTHS_IN_A_YEAR) };
}

export function quarterPreset(year: number, quarter: Quarter): QuarterPreset {
  return {
    year,
    quarter,
    range: monthsRange(year, (quarter - 1) * MONTHS_IN_A_QUARTER, MONTHS_IN_A_QUARTER),
  };
}

export function monthPreset(year: number, month: number): MonthPreset {
  return { year, month, range: monthsRange(year, month - 1, 1) };
}

export function yearPresets(today: string): readonly YearPreset[] {
  return yearsAround(today, YEAR_SPAN).map(yearPreset);
}

export function quarterPresets(today: string): readonly PresetRow<QuarterPreset>[] {
  return yearsAround(today, QUARTER_SPAN).map((year) => ({
    year,
    presets: QUARTERS.map((quarter) => quarterPreset(year, quarter)),
  }));
}

export function monthPresets(today: string): readonly PresetRow<MonthPreset>[] {
  return yearsAround(today, MONTH_SPAN).map((year) => ({
    year,
    presets: Array.from({ length: MONTHS_IN_A_YEAR }, (_, monthIndex) => monthPreset(year, monthIndex + 1)),
  }));
}

function relativeRange(today: string, direction: RelativeDirection, months: number): DayRange {
  return {
    from: direction === 'next' ? today : firstDayOfLastMonths(today, months),
    to: direction === 'last' ? today : lastDayOfNextMonths(today, months),
  };
}

export function relativePresets(today: string): readonly RelativePreset[] {
  return RELATIVE_LENGTHS.flatMap((months) =>
    RELATIVE_DIRECTIONS.map((direction) => ({
      direction,
      months,
      range: relativeRange(today, direction, months),
    })),
  );
}

const RELATIVE_MONTH_WINDOW: Readonly<Record<RelativeDirection, (months: number) => Span>> = {
  last: (months) => ({ back: months - 1, ahead: 0 }),
  next: (months) => ({ back: 0, ahead: months - 1 }),
  around: (months) => ({ back: months, ahead: months }),
};

function relativeMonths(today: string, direction: RelativeDirection, months: number): DayRange {
  const { back, ahead } = RELATIVE_MONTH_WINDOW[direction](months);
  return monthsRange(yearOf(today), monthOf(today) - 1 - back, back + ahead + 1);
}

export function relativeMonthPresets(today: string): readonly RelativePreset[] {
  return RELATIVE_MONTH_COUNTS.flatMap((months) =>
    RELATIVE_DIRECTIONS.map((direction) => ({
      direction,
      months,
      range: relativeMonths(today, direction, months),
    })),
  );
}

function quarterOf(month: number): Quarter {
  return Math.ceil(month / MONTHS_IN_A_QUARTER) as Quarter;
}

export function currentPeriod(today: string): CurrentPeriod {
  const month = monthOf(today);
  return {
    year: yearOf(today),
    quarter: quarterOf(month),
    month,
  };
}

export type PresetGranularity = 'day' | 'month';

export type PresetChoice =
  | { readonly kind: 'year'; readonly year: number }
  | { readonly kind: 'quarter'; readonly year: number; readonly quarter: Quarter }
  | { readonly kind: 'month'; readonly year: number; readonly month: number }
  | { readonly kind: 'relative'; readonly direction: RelativeDirection; readonly months: number };


const RELATIVE_PRESETS: Readonly<
  Record<PresetGranularity, (today: string) => readonly RelativePreset[]>
> = {
  day: relativePresets,
  month: relativeMonthPresets,
};

export function relativePresetsFor(
  granularity: PresetGranularity,
  today: string,
): readonly RelativePreset[] {
  return RELATIVE_PRESETS[granularity](today);
}

export const PRESET_FIELD = 'preset';

export function presetParam(choice: PresetChoice): string {
  switch (choice.kind) {
    case 'year':
      return `year:${String(choice.year)}`;
    case 'quarter':
      return `quarter:${String(choice.year)}:${String(choice.quarter)}`;
    case 'month':
      return `month:${String(choice.year)}:${String(choice.month)}`;
    case 'relative':
      return `relative:${choice.direction}:${String(choice.months)}`;
  }
}

const POSITIVE_INTEGER = /^[1-9]\d*$/;

const YEAR_DIGITS = /^[1-9]\d{0,3}$/;

function numberUpTo(text: string | undefined, most: number): number | undefined {
  const value = POSITIVE_INTEGER.test(text ?? '') ? Number(text) : undefined;
  return value !== undefined && value <= most ? value : undefined;
}

function relativeChoiceOf(direction: string | undefined, months: string | undefined): PresetChoice | undefined {
  const found = RELATIVE_DIRECTIONS.find((candidate) => candidate === direction);
  const count = numberUpTo(months, Number.MAX_SAFE_INTEGER);
  return found && count !== undefined ? { kind: 'relative', direction: found, months: count } : undefined;
}

export function presetChoiceOf(param: string | null | undefined): PresetChoice | undefined {
  const [kind, first, second, ...extra] = (param ?? '').split(':');
  if (extra.length > 0) {
    return undefined;
  }
  if (kind === 'relative') {
    return relativeChoiceOf(first, second);
  }
  const year = YEAR_DIGITS.test(first ?? '') ? Number(first) : undefined;
  if (year === undefined || !isYear(year)) {
    return undefined;
  }
  if (kind === 'year') {
    return second === undefined ? { kind, year } : undefined;
  }
  if (kind === 'quarter') {
    const quarter = numberUpTo(second, QUARTERS.length);
    return quarter === undefined ? undefined : { kind, year, quarter: quarter as Quarter };
  }
  const month = numberUpTo(second, MONTHS_IN_A_YEAR);
  return kind === 'month' && month !== undefined ? { kind, year, month } : undefined;
}

function sameRange(first: DayRange, second: DayRange): boolean {
  return first.from === second.from && first.to === second.to;
}

function isYear(year: number): boolean {
  return calendarYearSchema.safeParse(year).success;
}

function chosenRelativeRange(
  chosen: PresetChoice | undefined,
  today: string,
  granularity: PresetGranularity,
): DayRange | undefined {
  if (chosen?.kind !== 'relative') {
    return undefined;
  }
  return relativePresetsFor(granularity, today).find(
    (preset) => preset.direction === chosen.direction && preset.months === chosen.months,
  )?.range;
}

function calendarChoiceOf(range: DayRange): PresetChoice | undefined {
  const year = yearOf(range.from);
  const month = monthOf(range.from);
  const quarter = quarterOf(month);
  if (!isYear(year)) {
    return undefined;
  }
  if (sameRange(yearPreset(year).range, range)) {
    return { kind: 'year', year };
  }
  if (sameRange(quarterPreset(year, quarter).range, range)) {
    return { kind: 'quarter', year, quarter };
  }
  return sameRange(monthPreset(year, month).range, range) ? { kind: 'month', year, month } : undefined;
}

export function appliedPreset(
  range: DayRange,
  today: string,
  granularity: PresetGranularity,
  chosen?: PresetChoice,
): PresetChoice | undefined {
  const chosenRange = chosenRelativeRange(chosen, today, granularity);
  if (chosen && chosenRange && sameRange(chosenRange, range)) {
    return chosen;
  }
  const calendar = calendarChoiceOf(range);
  if (calendar) {
    return calendar;
  }
  const relative = relativePresetsFor(granularity, today).find((preset) =>
    sameRange(preset.range, range),
  );
  return relative
    ? { kind: 'relative', direction: relative.direction, months: relative.months }
    : undefined;
}
