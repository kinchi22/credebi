import { type IncomeStatementTrendPeriodOutput, type TrendUnit } from '@repo/contracts';
import { monthOf, quarterOf } from '@repo/core/entries';

const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

const STEP_MULTIPLES = [1, 2, 2.5, 5] as const;

const MOST_STEPS = 4;

function stepFor(span: number): number {
  const rough = span / MOST_STEPS;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = STEP_MULTIPLES.map((multiple) => multiple * power).find((candidate) => candidate >= rough);
  return Math.max(1, step ?? 10 * power);
}

export function fittedTicks(values: readonly number[]): readonly number[] {
  const lowest = Math.min(0, ...values);
  const highest = Math.max(0, ...values);
  if (lowest === highest) {
    return [0, 1];
  }
  const step = stepFor(highest - lowest);
  const first = Math.floor(lowest / step);
  const last = Math.ceil(highest / step);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}

export function domainOf(ticks: readonly number[]): [number, number] {
  return [ticks[0] ?? 0, ticks[ticks.length - 1] ?? 0];
}

export function monthTick(month: string): string {
  return `${month.slice(2, 4)}.${month.slice(5, 7)}`;
}

export function dayTick(day: string): string {
  return `${day.slice(2, 4)}.${day.slice(5, 7)}.${day.slice(8, 10)}`;
}

export type TickedPeriod = Pick<IncomeStatementTrendPeriodOutput, 'from' | 'to' | 'partial'>;

const PERIOD_NAMES: Readonly<Record<TrendUnit, (from: string) => string>> = {
  month: monthTick,
  quarter: (from) => `${from.slice(2, 4)}.Q${String(quarterOf(monthOf(from)))}`,
  year: (from) => from.slice(0, 4),
};

export function periodTick(unit: TrendUnit, { from, to, partial }: TickedPeriod): string {
  const name = PERIOD_NAMES[unit](from);
  if (!partial) {
    return name;
  }
  const counted = from === to ? from.slice(5, 7) : `${from.slice(5, 7)}\u2013${to.slice(5, 7)}`;
  return `${name} (${counted})`;
}

export function compactAmount(amount: number): string {
  return COMPACT.format(amount);
}
