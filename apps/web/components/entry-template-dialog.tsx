'use client';

import { useTranslations } from 'next-intl';
import {
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateOutput,
  NO_REPEAT,
  REPEAT_FORM_FIELDS,
  type PostedEntry,
} from '@repo/contracts';
import { useCallback, useRef, type ReactNode, type Ref } from 'react';
import { type EntryFormAction, type EntryFormState } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { formModeFor } from './entry-lines';
import { fillFromTemplate } from './entry-template-fill';
import { type RepeatDraft } from './repeat-fields';
import { useBrowserToday } from './use-browser-today';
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
  readonly startsRepeating?: boolean | undefined;
  readonly onSaved?: (repeats: boolean) => void;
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
  readonly onSaved: (repeats: boolean) => void;
};

function TemplateForm({
  chart,
  entryFormMode,
  action,
  entry,
  template,
  startsRepeating,
  titleId,
  close,
  onSaved,
}: TemplateFormProps): ReactNode {
  const source = entry ?? template;
  const mode = source === undefined ? entryFormMode : formModeFor(source, entryFormMode);
  const EntryForm = FORM_BY_MODE[mode];
  const filled = template === undefined ? undefined : fillFromTemplate(mode, template, chart);
  const today = useBrowserToday();
  const repeat: RepeatDraft = template?.repeat ?? {
    every: startsRepeating === true ? 'month' : NO_REPEAT,
    firstDay: entry?.entryDate ?? today ?? '',
    monthEnd: false,
    weekend: 'stay',
  };
  const repeats = useRef(false);
  const saving: EntryFormAction = useCallback(
    (previous, form) => {
      repeats.current = form.get(REPEAT_FORM_FIELDS.every) !== NO_REPEAT;
      return action(previous, form);
    },
    [action],
  );
  const saved = useCallback(() => {
    close();
    onSaved(repeats.current);
  }, [close, onSaved]);

  return (
    <EntryForm
      action={saving}
      chart={chart}
      titles={NO_TITLES}
      templating={{
        entry,
        template: filled?.outcome === 'filled' ? filled : undefined,
        titleId,
        repeat,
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
  startsRepeating,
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
      described
    >
      {(titleId, close) => (
        <TemplateForm
          chart={chart}
          entryFormMode={entryFormMode}
          action={action}
          entry={entry}
          template={template}
          startsRepeating={startsRepeating}
          titleId={titleId}
          close={close}
          onSaved={onSaved}
        />
      )}
    </EntryFormDialog>
  );
}
