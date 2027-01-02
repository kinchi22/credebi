'use client';

import { useCallback, useId, useImperativeHandle, useMemo, useState, type ReactNode, type Ref } from 'react';
import { CloseButton } from './close-button';
import { DiscardChanges } from './discard-changes';
import { inputOf } from './entry-form';
import { useUnsavedInput, type UnsavedInput } from './leave-guard';
import { SheetBar } from './sheet';
import { useChangeGuard } from './use-change-guard';
import { useModalDialog, type OpenableDialog } from './use-modal-dialog';

export type EntryFormDialogProps = {
  readonly title: string;
  readonly closeLabel: string;
  readonly discardBody: string;
  readonly unsaved: Pick<UnsavedInput, 'kind'>;
  readonly described?: boolean;
  readonly ref: Ref<OpenableDialog>;
  readonly children: (titleId: string, closeSaved: () => void, markSaved: () => void) => ReactNode;
};

export function EntryFormDialog({
  title,
  closeLabel,
  discardBody,
  unsaved: unsavedInput,
  described = false,
  ref,
  children,
}: EntryFormDialogProps): ReactNode {
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const [saved, setSaved] = useState(false);
  const markSaved = useCallback(() => {
    setSaved(true);
  }, []);
  const guard = useChangeGuard(dialog, saved, inputOf);
  const { changed } = guard;
  const { close: closeQuestion } = guard.discard;
  const { close: closeDialog } = dialog;
  const closeSaved = useCallback(() => {
    closeQuestion();
    closeDialog();
  }, [closeQuestion, closeDialog]);
  const { kind } = unsavedInput;
  const unsaved = useMemo(
    () => (dialog.open && !saved ? { kind, dirty: changed } : undefined),
    [dialog.open, saved, kind, changed],
  );
  useUnsavedInput(unsaved);
  useImperativeHandle(ref, () => ({
    open: (opener) => {
      setSaved(false);
      dialog.show(opener);
    },
  }));

  return (
    <>
      <dialog
        {...guard.dialogProps}
        tabIndex={-1}
        aria-labelledby={titleId}
        aria-describedby={described ? `${titleId}-notice` : undefined}
        className="m-0 h-full max-h-none w-full max-w-none border-0 outline-none bg-ground p-0 text-text backdrop:bg-ground-dark/60 wide:my-auto wide:mr-14 wide:ml-[17.5rem] wide:h-auto wide:max-h-[calc(100dvh-4rem)] wide:w-auto wide:rounded-panel wide:border wide:border-border wide:bg-surface"
      >
        {dialog.open ? (
          <div className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]">
            <SheetBar titleId={titleId} title={title}>
              <CloseButton label={closeLabel} onClose={guard.requestClose} disabled={saved} />
            </SheetBar>
            <div className="min-h-0 grow overflow-y-auto p-4 wide:p-6">
              {children(titleId, closeSaved, markSaved)}
            </div>
          </div>
        ) : null}
      </dialog>
      <DiscardChanges dialog={guard.discard} body={discardBody} onDiscard={guard.discardChanges} />
    </>
  );
}
