'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type PostedEntry } from '@repo/contracts';
import { useCallback, type ReactNode, type Ref } from 'react';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { formModeFor } from './entry-lines';
import { type AddEntryTemplateAction } from './entry-template-dialog';
import { type OpenableDialog } from './use-modal-dialog';

export type SaveAsEntryTemplateProps = {
  readonly entry: PostedEntry;
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly action: AddEntryTemplateAction;
  readonly onSaved: () => void;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

const TEMPLATE_INPUT = { kind: 'template' } as const;

type SaveAsFormProps = Omit<SaveAsEntryTemplateProps, 'ref' | 'entryFormMode'> & {
  readonly titleId: string;
  readonly close: () => void;
  readonly mode: EntryFormMode;
};

function SaveAsForm({ entry, chart, action, onSaved, titleId, close, mode }: SaveAsFormProps): ReactNode {
  const EntryForm = FORM_BY_MODE[mode];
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

export function SaveAsEntryTemplate({
  entry,
  chart,
  entryFormMode,
  action,
  onSaved,
  ref,
}: SaveAsEntryTemplateProps): ReactNode {
  const t = useTranslations();

  return (
    <EntryFormDialog
      ref={ref}
      title={t('entryTemplates.saveAs')}
      closeLabel={t('entryTemplates.close')}
      discardBody={t('discardChanges.newTemplate')}
      unsaved={TEMPLATE_INPUT}
    >
      {(titleId, close) => (
        <SaveAsForm
          entry={entry}
          chart={chart}
          action={action}
          onSaved={onSaved}
          titleId={titleId}
          close={close}
          mode={formModeFor(entry, entryFormMode)}
        />
      )}
    </EntryFormDialog>
  );
}
