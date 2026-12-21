'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type EntryTemplateOutput } from '@repo/contracts';
import { type ReactNode, type Ref } from 'react';
import { type EntryFormAction, type EntryFormState } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { formModeFor } from './entry-lines';
import { startingTemplate } from './entry-template-start';
import { type OpenableDialog } from './use-modal-dialog';

export type AddEntryTemplateAction = EntryFormAction;

export type EditEntryTemplateAction = (
  id: string,
  previous: EntryFormState,
  form: FormData,
) => Promise<EntryFormState>;

export type EntryTemplateDialogProps = {
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly action: AddEntryTemplateAction;
  readonly editAction: EditEntryTemplateAction;
  readonly template: EntryTemplateOutput | undefined;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

const ADDING = {
  title: 'entryTemplates.addTitle',
  discard: 'discardChanges.newTemplate',
  unsaved: { kind: 'template' },
} as const;

const EDITING = {
  title: 'entryTemplates.editTitle',
  discard: 'discardChanges.template',
  unsaved: { kind: 'editedTemplate' },
} as const;

export function EntryTemplateDialog({
  chart,
  entryFormMode,
  action,
  editAction,
  template,
  ref,
}: EntryTemplateDialogProps): ReactNode {
  const t = useTranslations();
  const copy = template === undefined ? ADDING : EDITING;
  const EntryForm = FORM_BY_MODE[template === undefined ? entryFormMode : formModeFor(template, entryFormMode)];

  return (
    <EntryFormDialog
      ref={ref}
      title={t(copy.title)}
      closeLabel={t('entryTemplates.close')}
      discardBody={t(copy.discard)}
      unsaved={copy.unsaved}
    >
      {(titleId, close) => (
        <EntryForm
          action={template === undefined ? action : editAction.bind(null, template.id)}
          chart={chart}
          titles={NO_TITLES}
          templating={{
            titleId,
            onSaved: close,
            template: template === undefined ? undefined : startingTemplate(template, chart),
          }}
        />
      )}
    </EntryFormDialog>
  );
}
