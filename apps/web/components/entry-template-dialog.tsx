'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode } from '@repo/contracts';
import { type ReactNode, type Ref } from 'react';
import { type EntryFormAction } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { type OpenableDialog } from './use-modal-dialog';

export type AddEntryTemplateAction = EntryFormAction;

export type EntryTemplateDialogProps = {
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly action: AddEntryTemplateAction;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

const TEMPLATE_INPUT = { kind: 'template' } as const;

export function EntryTemplateDialog({
  chart,
  entryFormMode,
  action,
  ref,
}: EntryTemplateDialogProps): ReactNode {
  const t = useTranslations();
  const EntryForm = FORM_BY_MODE[entryFormMode];

  return (
    <EntryFormDialog
      ref={ref}
      title={t('entryTemplates.addTitle')}
      closeLabel={t('entryTemplates.close')}
      discardBody={t('discardChanges.newTemplate')}
      unsaved={TEMPLATE_INPUT}
    >
      {(titleId, close) => (
        <EntryForm
          action={action}
          chart={chart}
          titles={NO_TITLES}
          templating={{ titleId, onSaved: close }}
        />
      )}
    </EntryFormDialog>
  );
}
