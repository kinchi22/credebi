'use client';

import { useTranslations } from 'next-intl';
import {
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateOutput,
  type PostedEntry,
} from '@repo/contracts';
import { useCallback, type ReactNode, type Ref } from 'react';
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
  readonly action: EntryFormAction;
  readonly entry?: PostedEntry | undefined;
  readonly template?: EntryTemplateOutput | undefined;
  readonly onSaved?: () => void;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

const ADDING = {
  title: 'entryTemplates.addTitle',
  discard: 'discardChanges.newTemplate',
  unsaved: { kind: 'template' },
} as const;

const SAVING_AN_ENTRY = { ...ADDING, title: 'entryTemplates.saveAs' } as const;

const EDITING = {
  title: 'entryTemplates.editTitle',
  discard: 'discardChanges.template',
  unsaved: { kind: 'editedTemplate' },
} as const;

const NOTHING_TO_ANNOUNCE = (): void => undefined;

type TemplateFormProps = Omit<EntryTemplateDialogProps, 'ref' | 'onSaved'> & {
  readonly titleId: string;
  readonly close: () => void;
  readonly onSaved: () => void;
};

function TemplateForm({
  chart,
  entryFormMode,
  action,
  entry,
  template,
  titleId,
  close,
  onSaved,
}: TemplateFormProps): ReactNode {
  const source = entry ?? template;
  const EntryForm = FORM_BY_MODE[source === undefined ? entryFormMode : formModeFor(source, entryFormMode)];
  const saved = useCallback(() => {
    close();
    onSaved();
  }, [close, onSaved]);

  return (
    <EntryForm
      action={action}
      chart={chart}
      titles={NO_TITLES}
      templating={{
        entry,
        template: template === undefined ? undefined : startingTemplate(template, chart),
        titleId,
        onSaved: saved,
      }}
    />
  );
}

export function EntryTemplateDialog({
  chart,
  entryFormMode,
  action,
  entry,
  template,
  onSaved = NOTHING_TO_ANNOUNCE,
  ref,
}: EntryTemplateDialogProps): ReactNode {
  const t = useTranslations();
  const copy = template !== undefined ? EDITING : entry === undefined ? ADDING : SAVING_AN_ENTRY;

  return (
    <EntryFormDialog
      ref={ref}
      title={t(copy.title)}
      closeLabel={t('entryTemplates.close')}
      discardBody={t(copy.discard)}
      unsaved={copy.unsaved}
    >
      {(titleId, close) => (
        <TemplateForm
          chart={chart}
          entryFormMode={entryFormMode}
          action={action}
          entry={entry}
          template={template}
          titleId={titleId}
          close={close}
          onSaved={onSaved}
        />
      )}
    </EntryFormDialog>
  );
}
