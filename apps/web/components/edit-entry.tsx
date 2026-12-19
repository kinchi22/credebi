'use client';

import { useTranslations } from 'next-intl';
import {
  type ChartOutput,
  type EntryFormMode,
  type OfferedTitle,
  type PostedEntry,
} from '@repo/contracts';
import { PencilIcon } from '@repo/ui';
import { useId, useMemo, type ReactNode } from 'react';
import { useChangeGuard } from './use-change-guard';
import { CloseButton } from './close-button';
import { ROW_ICON_BUTTON } from './control-classes';
import { DiscardChanges } from './discard-changes';
import { useUnsavedInput } from './leave-guard';
import { type EntryFormProps, type EntryFormState } from './entry-form';
import { hasOneLinePerSide } from './entry-lines';
import { useModalDialog } from './use-modal-dialog';
import { MultiLineEntryForm } from './multi-line-entry-form';
import { SheetBar } from './sheet';
import { TwoLineEntryForm } from './two-line-entry-form';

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
};

const FORM_BY_MODE: Readonly<Record<EntryFormMode, (props: EntryFormProps) => ReactNode>> = {
  'two-line': TwoLineEntryForm,
  'multi-line': MultiLineEntryForm,
};

const modeFor = (entry: PostedEntry, chosen: EntryFormMode): EntryFormMode =>
  chosen === 'two-line' && hasOneLinePerSide(entry) ? 'two-line' : 'multi-line';

export function EditEntry({ entry, chart, titles, entryFormMode, action }: EditEntryProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const guard = useChangeGuard(dialog);
  const { changed } = guard;
  const changedEntrySentence = t('discardChanges.entry');
  const unsaved = useMemo(
    () => (dialog.open ? { sentence: changedEntrySentence, dirty: changed } : undefined),
    [dialog.open, changedEntrySentence, changed],
  );
  useUnsavedInput(unsaved);
  const EntryForm = FORM_BY_MODE[modeFor(entry, entryFormMode)];

  return (
    <>
      <button
        type="button"
        aria-label={t('editEntry.open')}
        onClick={(event) => {
          dialog.show(event.currentTarget);
        }}
        className={ROW_ICON_BUTTON}
      >
        <PencilIcon />
      </button>
      <dialog
        {...guard.dialogProps}
        tabIndex={-1}
        aria-labelledby={titleId}
        className="m-0 h-full max-h-none w-full max-w-none border-0 outline-none bg-ground p-0 text-text backdrop:bg-ground-dark/60 wide:my-auto wide:mr-14 wide:ml-[17.5rem] wide:h-auto wide:max-h-[calc(100dvh-4rem)] wide:w-auto wide:rounded-panel wide:border wide:border-border wide:bg-surface"
      >
        {dialog.open ? (
          <div className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]">
            <SheetBar titleId={titleId} title={t('editEntry.title')}>
              <CloseButton label={t('editEntry.close')} onClose={guard.requestClose} />
            </SheetBar>
            <div className="min-h-0 grow overflow-y-auto p-4 wide:p-6">
              <EntryForm
                action={action.bind(null, entry.id)}
                chart={chart}
                titles={titles}
                editing={{ entry, titleId, onSaved: dialog.close }}
              />
            </div>
          </div>
        ) : null}
      </dialog>
      <DiscardChanges
        dialog={guard.discard}
        body={changedEntrySentence}
        onDiscard={guard.discardChanges}
      />
    </>
  );
}
