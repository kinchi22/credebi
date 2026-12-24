import { type BarKind } from './budget-bar';

export const BAR_FILL: Readonly<Record<BarKind, { readonly within: string; readonly over: string }>> = {
  revenue: { within: 'bg-bar-revenue', over: 'bg-bar-revenue-over' },
  expense: { within: 'bg-bar-expense', over: 'bg-bar-expense-over' },
  net: { within: 'bg-bar-net', over: 'bg-bar-net-over' },
};

export const OVER_TEXT: Readonly<Record<BarKind, string>> = {
  revenue: 'text-bar-revenue-over',
  expense: 'text-bar-expense-over',
  net: 'text-bar-net-over',
};
