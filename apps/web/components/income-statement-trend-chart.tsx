'use client';

import { type IncomeStatementTrendOutput } from '@repo/contracts';
import {
  activeDotLook,
  AXIS_LOOK,
  ChartKey,
  ChartTooltipCard,
  CURSOR_LOOK,
  dotLook,
  GRID_LOOK,
  strokeWidthOf,
  ZERO_LINE_LOOK,
  type ChartSeriesLook,
} from '@repo/ui/chart-look';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { formatAmount } from './amount';
import { compactAmount, fittedTicks, monthTick } from './chart-axis';
import { TREND_CHART_FRAME } from './text-classes';
import { useMonthLabel } from './use-month-label';

const FULL = '100%';

const MONTH_KEY = 'month';

type TrendSeries = {
  readonly key: 'revenue' | 'expense' | 'netIncome';
  readonly label: 'totalRevenue' | 'totalExpense' | 'netIncome';
  readonly look: ChartSeriesLook;
};

const REVENUE: TrendSeries = {
  key: 'revenue',
  label: 'totalRevenue',
  look: { color: 'var(--color-bar-revenue)', bar: true },
};

const EXPENSE: TrendSeries = {
  key: 'expense',
  label: 'totalExpense',
  look: { color: 'var(--color-bar-expense)', bar: true },
};

const NET_INCOME: TrendSeries = {
  key: 'netIncome',
  label: 'netIncome',
  look: { color: 'var(--color-accent-text)', emphasised: true },
};

const SERIES: readonly TrendSeries[] = [REVENUE, EXPENSE, NET_INCOME];

export type IncomeStatementTrendChartProps = {
  readonly months: IncomeStatementTrendOutput['months'];
};

export function IncomeStatementTrendChart({ months }: IncomeStatementTrendChartProps): ReactNode {
  const t = useTranslations();
  const monthLabel = useMonthLabel();
  const labelOf = ({ label }: TrendSeries): string => t(`incomeStatement.${label}`);
  const ticks = fittedTicks(months.flatMap((month) => SERIES.map(({ key }) => month[key])));
  const domain = [ticks[0] ?? 0, ticks[ticks.length - 1] ?? 0];

  const tooltip = ({ active, label }: TooltipContentProps): ReactNode => {
    const month = months.find((candidate) => candidate.month === label);
    if (!active || month === undefined) {
      return null;
    }
    return (
      <ChartTooltipCard
        title={monthLabel(month.month)}
        rows={SERIES.map((series) => ({
          key: series.key,
          label: labelOf(series),
          look: series.look,
          value: formatAmount(month[series.key]),
          negative: month[series.key] < 0,
        }))}
      />
    );
  };

  return (
    <>
      <div className={TREND_CHART_FRAME}>
        <ResponsiveContainer width={FULL} height={FULL}>
          <ComposedChart
            data={[...months]}
            margin={{ top: 12, right: 16, bottom: 0, left: 0 }}
            barGap={0}
            aria-label={t('incomeStatementTrendPage.title')}
          >
            <CartesianGrid {...GRID_LOOK} />
            <XAxis dataKey={MONTH_KEY} tickFormatter={monthTick} minTickGap={24} {...AXIS_LOOK} />
            <YAxis
              domain={domain}
              ticks={[...ticks]}
              tickFormatter={compactAmount}
              width={56}
              {...AXIS_LOOK}
            />
            <Tooltip content={tooltip} cursor={CURSOR_LOOK} isAnimationActive={false} />
            {[REVENUE, EXPENSE].map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={labelOf(series)}
                fill={series.look.color}
                isAnimationActive={false}
              />
            ))}
            <ReferenceLine {...ZERO_LINE_LOOK} />
            <Line
              dataKey={NET_INCOME.key}
              name={labelOf(NET_INCOME)}
              type="monotone"
              stroke={NET_INCOME.look.color}
              strokeWidth={strokeWidthOf(NET_INCOME.look)}
              dot={dotLook(NET_INCOME.look)}
              activeDot={activeDotLook(NET_INCOME.look)}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartKey items={SERIES.map((series) => ({ key: series.key, label: labelOf(series), look: series.look }))} />
    </>
  );
}
