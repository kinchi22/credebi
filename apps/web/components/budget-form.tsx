'use client';

import Form from 'next/form';
import { useTranslations } from 'next-intl';
import { BUDGET_FIELDS } from '@repo/contracts';
import { type PeriodStep } from '@repo/core/entries';
import { PANEL } from '@repo/ui';
import { useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { BUDGET_PATH } from '../server/return-path';
import { DATE_CONTROL, FIELD, FIELD_LABEL } from './control-classes';
import { MonthInput } from './month-input';
import { PendingSubmitButton } from './pending-submit-button';
import { PeriodStepButtons } from './period-step-buttons';
import { SteppedTitle } from './stepped-title';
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
  const [halfTyped, setHalfTyped] = useState(false);
  const field = useRef<HTMLDivElement>(null);

  const submitMonth = ({ range }: PeriodStep): void => {
    flushSync(() => {
      setMonth(range.from);
    });
    field.current?.closest('form')?.requestSubmit();
  };

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={BUDGET_PATH}
      prefetch={false}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <SteppedTitle id={`${id}-title`} text={t('form')}>
        <PeriodStepButtons
          granularity="month"
          shown={halfTyped ? undefined : { range: { from: month, to: month }, byDays: false }}
          onStep={submitMonth}
        />
      </SteppedTitle>
      <div ref={field} className={FIELD}>
        <label htmlFor={`${id}-month`} className={FIELD_LABEL}>
          {t('month')}
        </label>
        <MonthInput
          id={`${id}-month`}
          name={BUDGET_FIELDS.month}
          month={month}
          onMonth={setMonth}
          onEmptied={() => {
            setMonth('');
          }}
          onHalfTyped={setHalfTyped}
          today={today}
          className={DATE_CONTROL}
          rootClassName={MONTH_ROOT}
        />
      </div>
      <PendingSubmitButton label={t('show')} pendingLabel={t('showPending')} />
    </Form>
  );
}
