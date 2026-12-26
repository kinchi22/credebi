import { BAR_FILL } from './budget-bar-classes';

export type ReportAccountType = 'asset' | 'liability' | 'revenue' | 'expense';

export type ReportBarKind = ReportAccountType | 'net';

export const REPORT_BAR_FILL: Readonly<Record<ReportBarKind, string>> = {
  asset: 'bg-bar-asset',
  liability: 'bg-bar-liability',
  revenue: BAR_FILL.revenue.within,
  expense: BAR_FILL.expense.within,
  net: BAR_FILL.net.within,
};
