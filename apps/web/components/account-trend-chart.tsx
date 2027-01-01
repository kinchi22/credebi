'use client';

import { type AccountTrendOutput } from '@repo/contracts';
import {
  CHART_LOOK,
  ChartTooltipCard,
  GRID_LOOK,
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
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { formatAmount } from './amount';
import { compactAmount, dayTick, domainOf, fittedTicks } from './chart-axis';
import { ReportShownPeriod } from './report-shown-period';
import { ACCOUNT_TREND_CHART_FRAME } from './text-classes';
import { useChartKeys } from './use-chart-keys';

const FULL = '100%';

const DAY_KEY = 'day';

const AMOUNT_KEY = 'amount';

const ENDS_KEPT = { interval: 'preserveStartEnd' } as const;

type Trend = NonNullable<AccountTrendOutput>;

const BAR_COLORS: Readonly<Record<Trend['accountType'], string>> = {
  revenue: 'var(--color-bar-revenue)',
  expense: 'var(--color-bar-expense)',
};

export type AccountTrendChartProps = {
  readonly label: string;
  readonly accountType: Trend['accountType'];
  readonly days: Trend['days'];
};

export function AccountTrendChart({ label, accountType, days }: AccountTrendChartProps): ReactNode {
  const t = useTranslations();
  const ticks = fittedTicks(days.map(({ amount }) => amount));
  const look = { color: BAR_COLORS[accountType], bar: true };

  const { frame, onShow } = useChartKeys(days.map(({ day }) => day));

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
            label: t('accountTrend.amount'),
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
      <ResponsiveContainer width={FULL} height={FULL}>
        <ComposedChart data={[...days]} {...CHART_LOOK} aria-label={label}>
          <CartesianGrid {...GRID_LOOK} />
          <XAxis dataKey={DAY_KEY} tickFormatter={dayTick} {...X_AXIS_LOOK} {...ENDS_KEPT} />
          <YAxis domain={domainOf(ticks)} ticks={[...ticks]} tickFormatter={compactAmount} {...Y_AXIS_LOOK} />
          <Tooltip content={tooltip} {...TOOLTIP_LOOK} />
          <Bar dataKey={AMOUNT_KEY} fill={look.color} isAnimationActive={false} />
          <ReferenceLine {...ZERO_LINE_LOOK} />
          <ReportShownPeriod onShow={onShow} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
