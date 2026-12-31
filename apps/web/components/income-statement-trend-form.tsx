'use client';

import { type TrendUnit } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { INCOME_STATEMENT_TREND_PATH } from '../server/return-path';
import { MonthRangeForm } from './month-range-form';
import { TrendUnitChoice } from './trend-unit-choice';

export type IncomeStatementTrendFormProps = {
  readonly range: ShownRange;
  readonly unit: TrendUnit | undefined;
};

export function IncomeStatementTrendForm({ range, unit }: IncomeStatementTrendFormProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');

  return (
    <MonthRangeForm
      action={INCOME_STATEMENT_TREND_PATH}
      title={t('range')}
      show={t('show')}
      showPending={t('showPending')}
      range={range}
    >
      <TrendUnitChoice unit={unit} />
    </MonthRangeForm>
  );
}
