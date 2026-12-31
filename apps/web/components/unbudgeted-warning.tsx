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
  const { line, listed } = monthRangesText(months, {
    yearInEveryRange,
    month: (month) => presets('month', { month: monthOf(month) }),
    monthOfYear,
    span: (first, last) => t('span', { first, last }),
    list: (soFar, next) => t('list', { soFar, next }),
    more: (shown, count) => t('more', { months: shown, count }),
  });
  return (
    <WarningWithHelpTip message={t('line', { months: line })}>
      {t('explanation')}
      {listed.length > 0 ? (
        <ul tabIndex={0} className="mt-2 max-h-40 overflow-y-auto overscroll-contain">
          {listed.map((range, index) => (
            <li key={index}>{range}</li>
          ))}
        </ul>
      ) : null}
    </WarningWithHelpTip>
  );
}
