import { type TrendUnit } from '@repo/contracts';
import { monthOf, yearOf } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { type TickedPeriod } from './chart-axis';
import { yearText } from './month-text';
import { useMonthLabel } from './use-month-label';

const QUARTER_MONTHS = 3;

export function usePeriodLabel(unit: TrendUnit): (period: TickedPeriod) => string {
  const t = useTranslations();
  const monthLabel = useMonthLabel();
  const monthName = (month: string): string => t('datePresets.month', { month: monthOf(month) });
  const nameOf: Readonly<Record<TrendUnit, (from: string) => string>> = {
    month: monthLabel,
    quarter: (from) =>
      t('datePresets.periodOfYear', {
        period: t('datePresets.quarter', { quarter: String(Math.ceil(monthOf(from) / QUARTER_MONTHS)) }),
        year: yearText(yearOf(from)),
      }),
    year: (from) => yearText(yearOf(from)),
  };

  return ({ from, to, partial }) => {
    const period = nameOf[unit](from);
    if (!partial) {
      return period;
    }
    return from === to
      ? t('incomeStatementTrend.partialMonth', { period, month: monthName(from) })
      : t('incomeStatementTrend.partialMonths', { period, first: monthName(from), last: monthName(to) });
  };
}
