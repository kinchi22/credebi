'use client';

import Form from 'next/form';
import { useTranslations } from 'next-intl';
import { INCOME_STATEMENT_FIELDS } from '@repo/contracts';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { useId, type ReactNode } from 'react';
import { type StatementPeriod } from '../server/income-statement';
import { INCOME_STATEMENT_PATH } from '../server/return-path';
import { PendingSubmitButton } from './pending-submit-button';
import { RangeFields } from './range-fields';
import { useBrowserToday } from './use-browser-today';

export type IncomeStatementFormProps = {
  readonly period: StatementPeriod;
};

export function IncomeStatementForm({ period }: IncomeStatementFormProps): ReactNode {
  const t = useTranslations('incomeStatement');
  const id = useId();
  const today = useBrowserToday();

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={INCOME_STATEMENT_PATH}
      prefetch={false}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <h2 id={`${id}-title`} className={`w-full ${PANEL_TITLE}`}>
        {t('period')}
      </h2>

      <RangeFields granularity="day" names={INCOME_STATEMENT_FIELDS} from={period.from} to={period.to} today={today}>
        <PendingSubmitButton label={t('show')} pendingLabel={t('showPending')} />
      </RangeFields>
    </Form>
  );
}
