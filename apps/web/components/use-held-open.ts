import { useEffect } from 'react';
import { isInDialogAbove } from './dialog-above';
import { closestOf } from './use-dismiss-outside';
import { type ModalDialog } from './use-modal-dialog';

export function useHeldOpen(dialog: ModalDialog, busy: boolean): void {
  const held = busy && dialog.open;
  const element = dialog.dialogProps.ref;

  useEffect(() => {
    if (!held) return undefined;
    const refuseCloseRequest = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isInDialogAbove(closestOf(event.target), element.current)) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', refuseCloseRequest, true);
    return () => {
      window.removeEventListener('keydown', refuseCloseRequest, true);
    };
  }, [held, element]);
}
