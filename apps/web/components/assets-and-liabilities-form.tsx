import Form from 'next/form';
import { useTranslations } from 'next-intl';
import { ASSETS_AND_LIABILITIES_FIELDS } from '@repo/contracts';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { useId, type ReactNode } from 'react';
import { type ReportDay } from '../server/assets-and-liabilities';
import { ASSETS_AND_LIABILITIES_PATH } from '../server/return-path';
import { DATE_CONTROL, FIELD } from './control-classes';
import { DayInput } from './day-input';
import { PendingSubmitButton } from './pending-submit-button';

export type AssetsAndLiabilitiesFormProps = {
  readonly day: ReportDay;
};

export function AssetsAndLiabilitiesForm({ day }: AssetsAndLiabilitiesFormProps): ReactNode {
  const t = useTranslations('assetsAndLiabilities');
  const id = useId();

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={ASSETS_AND_LIABILITIES_PATH}
      prefetch={false}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <h2 id={`${id}-title`} className={`w-full ${PANEL_TITLE}`}>
        {t('reportDate')}
      </h2>

      <div className={FIELD}>
        <label htmlFor={`${id}-date`}>{t('date')}</label>
        <DayInput
          id={`${id}-date`}
          name={ASSETS_AND_LIABILITIES_FIELDS.date}
          day={day.date ?? ''}
          required
          autoComplete="off"
          className={DATE_CONTROL}
        />
      </div>

      <PendingSubmitButton label={t('show')} pendingLabel={t('showPending')} />
    </Form>
  );
}
