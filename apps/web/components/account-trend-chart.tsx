'use client';

import { type DrawnAccountTrendOutput } from '@repo/contracts';
import {
  CHART_FILL,
  CHART_LOOK,
  ChartTooltipCard,
  GRID_LOOK,
  KEPT_ENDS_LOOK,
  stepLineLook,
  TOOLTIP_LOOK,
  X_AXIS_LOOK,
  Y_AXIS_LOOK,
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
import { trendSubject } from './account-trend-subject';
import { formatAmount } from './amount';
import { compactAmount, dayTick, domainOf, fittedTicks } from './chart-axis';
import { ReportShownPeriod } from './report-shown-period';
import { ACCOUNT_TREND_CHART_FRAME } from './text-classes';
import { useChartKeys } from './use-chart-keys';

const DAY_KEY = 'day';

const AMOUNT_KEY = 'amount';

type Trend = DrawnAccountTrendOutput;

const LINE_COLORS: Readonly<Record<Extract<Trend, { figure: 'balance' }>['accountType'], string>> = {
  asset: 'var(--color-type-asset)',
  liability: 'var(--color-type-liability)',
  equity: 'var(--color-type-equity)',
};

const BAR_COLORS: Readonly<Record<Trend['accountType'], string>> = {
  asset: 'var(--color-bar-asset)',
  liability: 'var(--color-bar-liability)',
  equity: 'var(--color-bar-equity)',
  revenue: 'var(--color-bar-revenue)',
  expense: 'var(--color-bar-expense)',
};

function lookOf(trend: Trend): ChartSeriesLook {
  return trend.figure === 'balance'
    ? { color: LINE_COLORS[trend.accountType] }
    : { color: BAR_COLORS[trend.accountType], bar: true };
}

export type AccountTrendChartProps = {
  readonly label: string;
  readonly trend: Trend;
};

export function AccountTrendChart({ label, trend }: AccountTrendChartProps): ReactNode {
  const t = useTranslations();
  const { days, figure } = trend;
  const ticks = fittedTicks(days.map(({ amount }) => amount));
  const look = lookOf(trend);

  const { frame, onShow, sync, sender } = useChartKeys(days.map(({ day }) => day));

  const tooltip = ({ active, label: shownDay }: TooltipContentProps): ReactNode => {
    const shown = days.find(({ day }) => day === shownDay);
    if (!active || shown === undefined) {
      return null;
    }
    return (
      <ChartTooltipCard
        title={shown.day}
        rows={[
          {
            key: AMOUNT_KEY,
            label: t(`accountTrend.${trendSubject(trend)}`),
            look,
            value: formatAmount(shown.amount),
            negative: shown.amount < 0,
          },
        ]}
      />
    );
  };

  return (
    <div ref={frame} className={ACCOUNT_TREND_CHART_FRAME}>
      <ResponsiveContainer {...CHART_FILL}>
        <ComposedChart {...sync} data={[...days]} {...CHART_LOOK} aria-label={label}>
          <CartesianGrid {...GRID_LOOK} />
          <XAxis dataKey={DAY_KEY} tickFormatter={dayTick} {...X_AXIS_LOOK} {...KEPT_ENDS_LOOK} />
          <YAxis domain={domainOf(ticks)} ticks={[...ticks]} tickFormatter={compactAmount} {...Y_AXIS_LOOK} />
          <Tooltip content={tooltip} {...TOOLTIP_LOOK} />
          {figure === 'balance' ? (
            <Line dataKey={AMOUNT_KEY} {...stepLineLook(look, { dotted: days.length === 1 })} />
          ) : (
            <Bar dataKey={AMOUNT_KEY} fill={look.color} isAnimationActive={false} />
          )}
          <ReferenceLine {...ZERO_LINE_LOOK} />
          <ReportShownPeriod onShow={onShow} />
        </ComposedChart>
      </ResponsiveContainer>
      {sender}
    </div>
  );
}
