import { type Quarter } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { yearText } from './month-text';

export function useQuarterLabel(): (year: number, quarter: Quarter) => string {
  const t = useTranslations('datePresets');
  return (year, quarter) =>
    t('periodOfYear', { period: t('quarter', { quarter: String(quarter) }), year: yearText(year) });
}
