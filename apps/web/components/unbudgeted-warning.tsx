import { useLocale, useTranslations } from 'next-intl';
import { monthOf } from '@repo/core/entries';
import { type ReactNode } from 'react';
import { WarningWithHelpTip } from './help-tip';
import { monthRangesText } from './unbudgeted-months';
import { useMonthLabel } from './use-month-label';

export function UnbudgetedWarning({ months }: { readonly months: readonly string[] }): ReactNode {
  const t = useTranslations('budget.unbudgeted');
  const presets = useTranslations('datePresets');
  const monthOfYear = useMonthLabel();
  const yearInEveryRange = useLocale() === 'en';
  const named = monthRangesText(months, {
    yearInEveryRange,
    month: (month) => presets('month', { month: monthOf(month) }),
    monthOfYear,
    span: (first, last) => t('span', { first, last }),
    list: (soFar, next) => t('list', { soFar, next }),
  });
  return <WarningWithHelpTip message={t('line', { months: named })}>{t('explanation')}</WarningWithHelpTip>;
}
