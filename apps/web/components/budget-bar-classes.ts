import { type BarKind } from './budget-bar';

type BarFill = { readonly track: string; readonly within: string; readonly over: string };

export const BAR_FILL: Readonly<Record<BarKind, BarFill>> = {
  revenue: { track: 'bg-bar-revenue-track', within: 'bg-bar-revenue', over: 'bg-bar-revenue-over' },
  expense: { track: 'bg-bar-expense-track', within: 'bg-bar-expense', over: 'bg-bar-expense-over' },
  net: { track: 'bg-bar-net-track', within: 'bg-bar-net', over: 'bg-bar-net-over' },
};

export const PAST_TEXT: Readonly<Record<BarKind, string>> = {
  revenue: 'text-bar-revenue',
  expense: 'text-bar-expense',
  net: 'text-bar-net',
};

export type BarThickness = 'sum' | 'account';

export const BAR_THICKNESS: Readonly<Record<BarThickness, { readonly height: string; readonly line: string; readonly phoneLine: string }>> = {
  sum: { height: 'h-6', line: 'leading-6', phoneLine: 'max-wide:leading-6' },
  account: { height: 'h-4', line: 'leading-4', phoneLine: 'max-wide:leading-4' },
};
