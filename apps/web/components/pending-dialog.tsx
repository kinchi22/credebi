'use client';

import { type ReactNode } from 'react';
import { CONFIRMATION_DIALOG } from './control-classes';
import { useHeldOpen } from './use-held-open';
import { type ModalDialog } from './use-modal-dialog';

export type PendingDialogProps = {
  readonly dialog: ModalDialog;
  readonly titleId: string;
  readonly descriptionId?: string;
  readonly pending: boolean;
  readonly children: ReactNode;
};

export function PendingDialog({ dialog, titleId, descriptionId, pending, children }: PendingDialogProps): ReactNode {
  useHeldOpen(dialog, pending);

  return (
    <dialog
      {...dialog.dialogProps}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        if (pending) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        if (!pending) {
          dialog.closeOnScrim(event);
        }
      }}
      className={CONFIRMATION_DIALOG}
    >
      {dialog.open ? children : null}
    </dialog>
  );
}
