'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { BUDGET_PATH } from '../server/return-path';
import { MonthRangeForm } from './month-range-form';

export type BudgetFormProps = {
  readonly range: ShownRange;
};

export function BudgetForm({ range }: BudgetFormProps): ReactNode {
  const t = useTranslations('budget');

  return (
    <MonthRangeForm
      action={BUDGET_PATH}
      title={t('form')}
      show={t('show')}
      showPending={t('showPending')}
      range={range}
    />
  );
}
