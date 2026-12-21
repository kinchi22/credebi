'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type PostedEntry } from '@repo/contracts';
import { useCallback, type ReactNode, type Ref } from 'react';
import { type EntryFormAction } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { formModeFor } from './entry-lines';
import { type OpenableDialog } from './use-modal-dialog';

export type AddEntryTemplateAction = EntryFormAction;

export type EntryTemplateDialogProps = {
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly action: AddEntryTemplateAction;
  readonly entry?: PostedEntry | undefined;
  readonly onSaved?: () => void;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

const TEMPLATE_INPUT = { kind: 'template' } as const;

const NOTHING_TO_ANNOUNCE = (): void => undefined;

type TemplateFormProps = Omit<EntryTemplateDialogProps, 'ref' | 'onSaved'> & {
  readonly titleId: string;
  readonly close: () => void;
  readonly onSaved: () => void;
};

function TemplateForm({ chart, entryFormMode, action, entry, titleId, close, onSaved }: TemplateFormProps): ReactNode {
  const EntryForm = FORM_BY_MODE[entry === undefined ? entryFormMode : formModeFor(entry, entryFormMode)];
  const saved = useCallback(() => {
    close();
    onSaved();
  }, [close, onSaved]);

  return (
    <EntryForm
      action={action}
      chart={chart}
      titles={NO_TITLES}
      templating={{ entry, titleId, onSaved: saved }}
    />
  );
}

export function EntryTemplateDialog({
  chart,
  entryFormMode,
  action,
  entry,
  onSaved = NOTHING_TO_ANNOUNCE,
  ref,
}: EntryTemplateDialogProps): ReactNode {
  const t = useTranslations();

  return (
    <EntryFormDialog
      ref={ref}
      title={entry === undefined ? t('entryTemplates.addTitle') : t('entryTemplates.saveAs')}
      closeLabel={t('entryTemplates.close')}
      discardBody={t('discardChanges.newTemplate')}
      unsaved={TEMPLATE_INPUT}
    >
      {(titleId, close) => (
        <TemplateForm
          chart={chart}
          entryFormMode={entryFormMode}
          action={action}
          entry={entry}
          titleId={titleId}
          close={close}
          onSaved={onSaved}
        />
      )}
    </EntryFormDialog>
  );
}
