'use client';

import { useTranslations } from 'next-intl';
import {
  type ChartOutput,
  type EntryFormMode,
  type OfferedTitle,
  type PostedEntry,
} from '@repo/contracts';
import { type ReactNode, type Ref } from 'react';
import { type EntryFormState } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { EntryFormDialog } from './entry-form-dialog';
import { hasOneLinePerSide } from './entry-lines';
import { type OpenableDialog } from './use-modal-dialog';

export type EditEntryAction = (
  id: string,
  previous: EntryFormState,
  form: FormData,
) => Promise<EntryFormState>;

export type EditEntryProps = {
  readonly entry: PostedEntry;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly action: EditEntryAction;
  readonly ref: Ref<OpenableDialog>;
};

const modeFor = (entry: PostedEntry, chosen: EntryFormMode): EntryFormMode =>
  chosen === 'two-line' && hasOneLinePerSide(entry) ? 'two-line' : 'multi-line';

const EDITED_INPUT = { kind: 'editedEntry' } as const;

export function EditEntry({ entry, chart, titles, entryFormMode, action, ref }: EditEntryProps): ReactNode {
  const t = useTranslations();
  const EntryForm = FORM_BY_MODE[modeFor(entry, entryFormMode)];

  return (
    <EntryFormDialog
      ref={ref}
      title={t('editEntry.title')}
      closeLabel={t('editEntry.close')}
      discardBody={t('discardChanges.entry')}
      unsaved={EDITED_INPUT}
    >
      {(titleId, close) => (
        <EntryForm
          action={action.bind(null, entry.id)}
          chart={chart}
          titles={titles}
          editing={{ entry, titleId, onSaved: close }}
        />
      )}
    </EntryFormDialog>
  );
}
