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
import { compactAmount, periodTick } from './chart-axis';
import {
  EXPENSE,
  IncomeStatementTrendLegend,
  NET_INCOME,
  REVENUE,
  SERIES,
  type TrendSeries,
} from './income-statement-trend-series';
import { ReportShownPeriod } from './report-shown-period';
import { TREND_CHART_FRAME } from './text-classes';
import { useChartKeys } from './use-chart-keys';
import { usePeriodLabel } from './use-period-label';
import { useShownSeries, type ShownSeries } from './use-shown-series';

const FULL = '100%';

const PERIOD_KEY = 'from';

const ENDS_KEPT = { interval: 'preserveStartEnd' } as const;

export type IncomeStatementTrendChartProps = {
  readonly unit: IncomeStatementTrendOutput['unit'];
  readonly periods: IncomeStatementTrendOutput['periods'];
  readonly series: ShownSeries;
};

export function IncomeStatementTrendChart({ unit, periods, series: given }: IncomeStatementTrendChartProps): ReactNode {
  const t = useTranslations();
  const periodLabel = usePeriodLabel(unit);
  const tickOf = (from: string): string => {
    const period = periods.find((candidate) => candidate.from === from);
    return period === undefined ? '' : periodTick(unit, period);
  };
  const labelOf = ({ label }: TrendSeries): string => t(`incomeStatement.${label}`);
  const { shown, ticks, domain, toggle } = useShownSeries(SERIES, given, periods);

  const { frame, onShow } = useChartKeys(periods.map((period) => period.from));

  const tooltip = ({ active, label }: TooltipContentProps): ReactNode => {
    const period = periods.find((candidate) => candidate.from === label);
    if (!active || period === undefined) {
      return null;
    }
    return (
      <ChartTooltipCard
        title={periodLabel(period)}
        rows={SERIES.map((series) => ({
          key: series.key,
          label: labelOf(series),
          look: series.look,
          value: formatAmount(period[series.key]),
          negative: period[series.key] < 0,
        }))}
      />
    );
  };

  return (
    <>
      <div ref={frame} className={TREND_CHART_FRAME}>
        <ResponsiveContainer width={FULL} height={FULL}>
          <ComposedChart
            data={[...periods]}
            {...CHART_LOOK}
            barGap={0}
            aria-label={t('incomeStatementTrendPage.title')}
          >
            <CartesianGrid {...GRID_LOOK} />
            <XAxis dataKey={PERIOD_KEY} tickFormatter={tickOf} {...X_AXIS_LOOK} {...ENDS_KEPT} />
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
            <ReportShownPeriod onShow={onShow} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <IncomeStatementTrendLegend shown={shown} onToggle={toggle} />
    </>
  );
}
