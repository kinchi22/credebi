import { type IncomeTrendSeries } from '@repo/contracts';
import { ChartLegend, type ChartSeriesLook } from '@repo/ui/chart-look';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';

export type TrendSeries = {
  readonly key: 'revenue' | 'expense' | 'netIncome';
  readonly id: IncomeTrendSeries;
  readonly label: 'totalRevenue' | 'totalExpense' | 'netIncome';
  readonly look: ChartSeriesLook;
};

export const REVENUE: TrendSeries = {
  key: 'revenue',
  id: 'revenue',
  label: 'totalRevenue',
  look: { color: 'var(--color-bar-revenue-soft)', bar: true },
};

export const EXPENSE: TrendSeries = {
  key: 'expense',
  id: 'expense',
  label: 'totalExpense',
  look: { color: 'var(--color-bar-expense-soft)', bar: true },
};

export const NET_INCOME: TrendSeries = {
  key: 'netIncome',
  id: 'net-income',
  label: 'netIncome',
  look: { color: 'var(--color-accent-text)', emphasised: true },
};

export const SERIES: readonly TrendSeries[] = [REVENUE, EXPENSE, NET_INCOME];

export type IncomeStatementTrendLegendProps = {
  readonly shown: readonly TrendSeries['key'][];
  readonly onToggle: (key: TrendSeries['key']) => void;
};

export function IncomeStatementTrendLegend({ shown, onToggle }: IncomeStatementTrendLegendProps): ReactNode {
  const t = useTranslations();
  return (
    <ChartLegend
      label={t('incomeStatementTrend.series')}
      items={SERIES.map(({ key, label, look }) => ({
        key,
        label: t(`incomeStatement.${label}`),
        look,
        shown: shown.includes(key),
      }))}
      onToggle={onToggle}
    />
  );
}
