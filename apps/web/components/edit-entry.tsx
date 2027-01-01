'use client';

import { useTranslations } from 'next-intl';
import {
  type ChartOutput,
  type EntryFormMode,
  type OfferedTitle,
} from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { type EntryFormAction, type EntryFormState } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { formModeFor, type EditableEntry } from './entry-lines';
import { useLeaveGuard } from './leave-guard';
import { useWatchListRead } from './use-watch-list-read';
import { type OpenableDialog } from './use-modal-dialog';

export type EditEntryAction = (
  id: string,
  previous: EntryFormState,
  form: FormData,
) => Promise<EntryFormState>;

export type EditEntryProps = {
  readonly entry: EditableEntry;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly action: EntryFormAction;
  readonly ref: Ref<OpenableDialog>;
};

const EDITED_INPUT = { kind: 'editedEntry' } as const;

type EditedEntryFormProps = Omit<EditEntryProps, 'ref'> & {
  readonly titleId: string;
  readonly close: () => void;
  readonly markSaved: () => void;
};

function EditedEntryForm({ entry, chart, titles, entryFormMode, action, titleId, close, markSaved }: EditedEntryFormProps): ReactNode {
  const [opened] = useState(() => ({ entry, mode: formModeFor(entry, entryFormMode) }));
  const EntryForm = FORM_BY_MODE[opened.mode];
  const watchListRead = useWatchListRead();
  const savedListRead = useRef(Promise.resolve());
  const present = useRef(false);
  const { settle } = useLeaveGuard();

  useEffect(() => {
    present.current = true;
    return () => {
      present.current = false;
    };
  }, []);

  const save: EntryFormAction = async (previous, fields) => {
    const listRead = watchListRead();
    const result = await action(previous, fields);
    if (result.outcome === 'saved') {
      savedListRead.current = listRead;
      if (present.current) {
        markSaved();
        settle();
      }
    }
    return result;
  };

  const closeOnceRead = useCallback(() => {
    void savedListRead.current.then(() => {
      if (present.current) close();
    });
  }, [close]);

  return (
    <EntryForm
      action={save}
      chart={chart}
      titles={titles}
      editing={{ entry: opened.entry, titleId, onSaved: closeOnceRead }}
    />
  );
}

export function EditEntry({ entry, chart, titles, entryFormMode, action, ref }: EditEntryProps): ReactNode {
  const t = useTranslations();

  return (
    <EntryFormDialog
      ref={ref}
      title={t('editEntry.title')}
      closeLabel={t('editEntry.close')}
      discardBody={t('discardChanges.entry')}
      unsaved={EDITED_INPUT}
    >
      {(titleId, close, markSaved) => (
        <EditedEntryForm
          entry={entry}
          chart={chart}
          titles={titles}
          entryFormMode={entryFormMode}
          action={action}
          titleId={titleId}
          close={close}
          markSaved={markSaved}
        />
      )}
    </EntryFormDialog>
  );
}
