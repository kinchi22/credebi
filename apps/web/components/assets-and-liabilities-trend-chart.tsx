'use client';

import { useTranslations } from 'next-intl';
import { type TrendLine, type TrendMonthOutput } from '@repo/contracts';
import {
  CHART_FILL,
  CHART_LOOK,
  ChartLegend,
  ChartTooltipCard,
  GRID_LOOK,
  lineLook,
  TOOLTIP_LOOK,
  X_AXIS_LOOK,
  Y_AXIS_LOOK,
  ZERO_LINE_LOOK,
  type ChartSeriesLook,
} from '@repo/ui/chart-look';
import { type ReactNode } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { formatAmount } from './amount';
import { compactAmount, monthTick } from './chart-axis';
import { ReportShownPeriod } from './report-shown-period';
import { TREND_CHART_FRAME } from './text-classes';
import { useChartKeys } from './use-chart-keys';
import { useMonthLabel } from './use-month-label';
import { useShownSeries, type ShownSeries } from './use-shown-series';

const MONTH_KEY = 'month';

type TrendSeries = 'netWorth' | 'totalAssets' | 'totalLiabilities';

const SERIES: readonly { readonly key: TrendSeries; readonly id: TrendLine; readonly look: ChartSeriesLook }[] = [
  { key: 'netWorth', id: 'net-worth', look: { color: 'var(--color-accent-text)', emphasised: true } },
  { key: 'totalAssets', id: 'total-assets', look: { color: 'var(--color-type-asset)' } },
  { key: 'totalLiabilities', id: 'total-liabilities', look: { color: 'var(--color-type-liability)', dash: '6 4' } },
];

export type AssetsAndLiabilitiesTrendChartProps = {
  readonly months: readonly TrendMonthOutput[];
  readonly lines: ShownSeries;
};

export function AssetsAndLiabilitiesTrendChart({ months, lines }: AssetsAndLiabilitiesTrendChartProps): ReactNode {
  const t = useTranslations();
  const monthLabel = useMonthLabel();
  const labelOf = (key: TrendSeries): string => t(`assetsAndLiabilities.${key}`);
  const { shown, ticks, domain, toggle } = useShownSeries(SERIES, lines, months);

  const { frame, onShow, sync, sender } = useChartKeys(months.map((one) => one.month));

  const tooltip = ({ active, label }: TooltipContentProps): ReactNode => {
    const month = months.find((candidate) => candidate.month === label);
    if (!active || month === undefined) {
      return null;
    }
    return (
      <ChartTooltipCard
        title={monthLabel(month.month)}
        rows={SERIES.map(({ key, look }) => ({
          key,
          label: labelOf(key),
          look,
          value: formatAmount(month[key]),
          negative: month[key] < 0,
        }))}
      />
    );
  };

  return (
    <>
      <div ref={frame} className={TREND_CHART_FRAME}>
        <ResponsiveContainer {...CHART_FILL}>
          <LineChart
            {...sync}
            data={[...months]}
            {...CHART_LOOK}
            aria-label={t('assetsAndLiabilitiesTrendPage.title')}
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
            <ReferenceLine {...ZERO_LINE_LOOK} />
            <Tooltip content={tooltip} {...TOOLTIP_LOOK} />
            {SERIES.map(({ key, look }) => (
              <Line
                key={key}
                dataKey={key}
                hide={!shown.includes(key)}
                name={labelOf(key)}
                {...lineLook(look)}
              />
            ))}
            <ReportShownPeriod onShow={onShow} />
          </LineChart>
        </ResponsiveContainer>
        {sender}
      </div>
      <ChartLegend
        label={t('assetsAndLiabilitiesTrend.lines')}
        items={SERIES.map(({ key, look }) => ({ key, label: labelOf(key), look, shown: shown.includes(key) }))}
        onToggle={toggle}
      />
    </>
  );
}
