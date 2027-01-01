import { useLocale, useTranslations } from 'next-intl';
import { monthOf } from '@repo/core/entries';
import { type ReactNode } from 'react';
import { WarningWithHelpTip } from './help-tip';
import { writtenMonthRanges } from './unbudgeted-months';
import { useMonthLabel } from './use-month-label';

export function UnbudgetedWarning({ months }: { readonly months: readonly string[] }): ReactNode {
  const t = useTranslations('budget.unbudgeted');
  const presets = useTranslations('datePresets');
  const monthOfYear = useMonthLabel();
  const yearInEveryRange = useLocale() === 'en';
  const { line, listed } = writtenMonthRanges(months, {
    yearInEveryRange,
    month: (month) => presets('month', { month: monthOf(month) }),
    monthOfYear,
    span: (first, last) => t('span', { first, last }),
    list: (soFar, next) => t('list', { soFar, next }),
    more: (shown, count) => t('more', { months: shown, count }),
  });
  const message = t('line', { months: line });
  return (
    <WarningWithHelpTip
      message={message}
      list={
        listed.length > 0 ? (
          <ul aria-label={message} tabIndex={0} className="mt-2 max-h-40 overflow-y-auto">
            {listed.map((range, index) => (
              <li key={index}>{range}</li>
            ))}
          </ul>
        ) : null
      }
    >
      {t('explanation')}
    </WarningWithHelpTip>
  );
}
