'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { ASSETS_AND_LIABILITIES_TREND_PATH } from '../server/return-path';
import { MonthRangeForm } from './month-range-form';

export type AssetsAndLiabilitiesTrendFormProps = {
  readonly range: ShownRange;
};

export function AssetsAndLiabilitiesTrendForm({ range }: AssetsAndLiabilitiesTrendFormProps): ReactNode {
  const t = useTranslations('assetsAndLiabilitiesTrend');

  return (
    <MonthRangeForm
      action={ASSETS_AND_LIABILITIES_TREND_PATH}
      title={t('range')}
      show={t('show')}
      showPending={t('showPending')}
      range={range}
    />
  );
}
