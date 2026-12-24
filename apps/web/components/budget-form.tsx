'use client';

import Form from 'next/form';
import { useTranslations } from 'next-intl';
import { BUDGET_FIELDS } from '@repo/contracts';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { useId, useState, type ReactNode } from 'react';
import { BUDGET_PATH } from '../server/return-path';
import { DATE_CONTROL, FIELD, FIELD_LABEL } from './control-classes';
import { MonthInput } from './month-input';
import { PendingSubmitButton } from './pending-submit-button';
import { useBrowserToday } from './use-browser-today';

const MONTH_ROOT = 'wide:w-fit';

export type BudgetFormProps = {
  readonly month: string | undefined;
};

export function BudgetForm({ month: shown }: BudgetFormProps): ReactNode {
  const t = useTranslations('budget');
  const id = useId();
  const today = useBrowserToday();
  const [month, setMonth] = useState(shown ?? '');

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={BUDGET_PATH}
      prefetch={false}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <h2 id={`${id}-title`} className={`w-full ${PANEL_TITLE}`}>
        {t('form')}
      </h2>
      <div className={FIELD}>
        <label htmlFor={`${id}-month`} className={FIELD_LABEL}>
          {t('month')}
        </label>
        <MonthInput
          id={`${id}-month`}
          name={BUDGET_FIELDS.month}
          month={month}
          onMonth={setMonth}
          today={today}
          className={DATE_CONTROL}
          rootClassName={MONTH_ROOT}
        />
      </div>
      <PendingSubmitButton label={t('show')} pendingLabel={t('showPending')} />
    </Form>
  );
}
