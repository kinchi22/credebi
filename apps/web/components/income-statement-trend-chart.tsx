'use client';

import { type IncomeStatementTrendOutput } from '@repo/contracts';
import {
  CHART_LOOK,
  ChartTooltipCard,
  GRID_LOOK,
  lineLook,
  TOOLTIP_LOOK,
  X_AXIS_LOOK,
  Y_AXIS_LOOK,
  ZERO_LINE_LOOK,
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
import { compactAmount, monthTick } from './chart-axis';
import {
  EXPENSE,
  IncomeStatementTrendLegend,
  NET_INCOME,
  REVENUE,
  SERIES,
  type TrendSeries,
} from './income-statement-trend-series';
import { TREND_CHART_FRAME } from './text-classes';
import { useMonthLabel } from './use-month-label';
import { useShownSeries, type ShownSeries } from './use-shown-series';

const FULL = '100%';

const MONTH_KEY = 'month';

export type IncomeStatementTrendChartProps = {
  readonly months: IncomeStatementTrendOutput['months'];
  readonly series: ShownSeries;
};

export function IncomeStatementTrendChart({ months, series: given }: IncomeStatementTrendChartProps): ReactNode {
  const t = useTranslations();
  const monthLabel = useMonthLabel();
  const labelOf = ({ label }: TrendSeries): string => t(`incomeStatement.${label}`);
  const { shown, ticks, domain, toggle } = useShownSeries(SERIES, given, months);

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
            {...CHART_LOOK}
            barGap={0}
            aria-label={t('incomeStatementTrendPage.title')}
          >
            <CartesianGrid {...GRID_LOOK} />
            <XAxis dataKey={MONTH_KEY} tickFormatter={monthTick} {...X_AXIS_LOOK} />
            <YAxis
              domain={domain}
              ticks={[...ticks]}
              includeHidden
              allowDataOverflow
              tickFormatter={compactAmount}
              {...Y_AXIS_LOOK}
            />
            <Tooltip content={tooltip} {...TOOLTIP_LOOK} />
            {[REVENUE, EXPENSE].map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                hide={!shown.includes(series.key)}
                name={labelOf(series)}
                fill={series.look.color}
                isAnimationActive={false}
              />
            ))}
            <ReferenceLine {...ZERO_LINE_LOOK} />
            <Line
              dataKey={NET_INCOME.key}
              hide={!shown.includes(NET_INCOME.key)}
              name={labelOf(NET_INCOME)}
              {...lineLook(NET_INCOME.look)}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <IncomeStatementTrendLegend shown={shown} onToggle={toggle} />
    </>
  );
}
