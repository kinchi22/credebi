'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { INCOME_STATEMENT_TREND_PATH } from '../server/return-path';
import { MonthRangeForm } from './month-range-form';

export type IncomeStatementTrendFormProps = {
  readonly range: ShownRange;
};

export function IncomeStatementTrendForm({ range }: IncomeStatementTrendFormProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');

  return (
    <MonthRangeForm
      action={INCOME_STATEMENT_TREND_PATH}
      title={t('range')}
      show={t('show')}
      showPending={t('showPending')}
      range={range}
    />
  );
}
