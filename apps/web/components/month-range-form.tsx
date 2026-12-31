'use client';

import Form from 'next/form';
import { MONTH_RANGE_FIELDS } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { useId, type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { PendingSubmitButton } from './pending-submit-button';
import { RangeFields } from './range-fields';
import { useBrowserToday } from './use-browser-today';

export type MonthRangeFormProps = {
  readonly action: string;
  readonly title: string;
  readonly show: string;
  readonly showPending: string;
  readonly range: ShownRange;
  readonly children?: ReactNode;
};

export function MonthRangeForm({ action, title, show, showPending, range, children }: MonthRangeFormProps): ReactNode {
  const id = useId();
  const today = useBrowserToday();

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={action}
      prefetch={false}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <RangeFields
        heading={{ id: `${id}-title`, text: title }}
        granularity="month"
        names={MONTH_RANGE_FIELDS}
        from={range.from}
        to={range.to}
        today={today}
      >
        {children}
        <PendingSubmitButton label={show} pendingLabel={showPending} />
      </RangeFields>
    </Form>
  );
}
