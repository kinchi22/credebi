import { ChartKey, type ChartSeriesLook } from '@repo/ui/chart-look';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';

export type TrendSeries = {
  readonly key: 'revenue' | 'expense' | 'netIncome';
  readonly label: 'totalRevenue' | 'totalExpense' | 'netIncome';
  readonly look: ChartSeriesLook;
};

export const REVENUE: TrendSeries = {
  key: 'revenue',
  label: 'totalRevenue',
  look: { color: 'var(--color-bar-revenue)', bar: true },
};

export const EXPENSE: TrendSeries = {
  key: 'expense',
  label: 'totalExpense',
  look: { color: 'var(--color-bar-expense)', bar: true },
};

export const NET_INCOME: TrendSeries = {
  key: 'netIncome',
  label: 'netIncome',
  look: { color: 'var(--color-accent-text)', emphasised: true },
};

export const SERIES: readonly TrendSeries[] = [REVENUE, EXPENSE, NET_INCOME];

export function IncomeStatementTrendKey(): ReactNode {
  const t = useTranslations('incomeStatement');
  return <ChartKey items={SERIES.map(({ key, label, look }) => ({ key, label: t(label), look }))} />;
}
