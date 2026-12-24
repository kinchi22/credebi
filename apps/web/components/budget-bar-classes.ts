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

export const BUDGET_GRID = 'col-span-full grid grid-cols-subgrid';
export const BUDGET_ROW = `${BUDGET_GRID} items-center border-b border-border last:border-b-0`;
export const BUDGET_NAME = 'col-start-1 row-start-1 text-left wrap-anywhere wide:row-end-3';
