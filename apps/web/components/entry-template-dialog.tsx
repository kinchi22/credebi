'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode } from '@repo/contracts';
import { useId, useImperativeHandle, type ReactNode, type Ref } from 'react';
import { CloseButton } from './close-button';
import { DiscardChanges } from './discard-changes';
import { inputOf, type EntryFormState } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { SheetBar } from './sheet';
import { useChangeGuard } from './use-change-guard';
import { useModalDialog, type OpenableDialog } from './use-modal-dialog';

export type AddEntryTemplateAction = (
  previous: EntryFormState,
  form: FormData,
) => Promise<EntryFormState>;

export type EntryTemplateDialogProps = {
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly action: AddEntryTemplateAction;
  readonly ref: Ref<OpenableDialog>;
};

const NO_TITLES: readonly never[] = [];

export function EntryTemplateDialog({
  chart,
  entryFormMode,
  action,
  ref,
}: EntryTemplateDialogProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const guard = useChangeGuard(dialog, false, inputOf);
  useImperativeHandle(ref, () => ({
    open: (opener) => {
      dialog.show(opener);
    },
  }));
  const EntryForm = FORM_BY_MODE[entryFormMode];

  return (
    <>
      <dialog
        {...guard.dialogProps}
        tabIndex={-1}
        aria-labelledby={titleId}
        className="m-0 h-full max-h-none w-full max-w-none border-0 outline-none bg-ground p-0 text-text backdrop:bg-ground-dark/60 wide:my-auto wide:mr-14 wide:ml-[17.5rem] wide:h-auto wide:max-h-[calc(100dvh-4rem)] wide:w-auto wide:rounded-panel wide:border wide:border-border wide:bg-surface"
      >
        {dialog.open ? (
          <div className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]">
            <SheetBar titleId={titleId} title={t('entryTemplates.addTitle')}>
              <CloseButton label={t('entryTemplates.close')} onClose={guard.requestClose} />
            </SheetBar>
            <div className="min-h-0 grow overflow-y-auto p-4 wide:p-6">
              <EntryForm
                action={action}
                chart={chart}
                titles={NO_TITLES}
                templating={{ titleId, onSaved: dialog.close }}
              />
            </div>
          </div>
        ) : null}
      </dialog>
      <DiscardChanges
        dialog={guard.discard}
        body={t('discardChanges.newTemplate')}
        onDiscard={guard.discardChanges}
      />
    </>
  );
}
