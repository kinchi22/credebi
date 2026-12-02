import { useTranslations } from 'next-intl';
import { monthOf, yearOf } from '@repo/core/entries';
import { yearText } from './month-text';

export function useMonthLabel(): (month: string) => string {
  const t = useTranslations('datePresets');
  return (month) =>
    t('periodOfYear', {
      period: t('month', { month: monthOf(month) }),
      year: yearText(yearOf(month)),
    });
}
