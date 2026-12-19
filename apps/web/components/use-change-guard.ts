import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type SyntheticEvent,
} from 'react';
import { inputOf } from './entry-form';
import { useModalDialog, type ModalDialog } from './use-modal-dialog';

export type ChangeGuard = {
  readonly discard: ModalDialog;
  readonly requestClose: () => void;
  readonly changed: () => boolean;
  readonly discardChanges: () => void;
  readonly retakeSnapshot: () => void;
  readonly dialogProps: ModalDialog['dialogProps'] & {
    readonly onKeyDown: (event: KeyboardEvent<HTMLDialogElement>) => void;
    readonly onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
    readonly onClick: (event: MouseEvent<HTMLDialogElement>) => void;
  };
};

const fieldsIn = (dialog: HTMLDialogElement | null): string => {
  const form = dialog?.querySelector('form');
  return form ? JSON.stringify(inputOf(form)) : '';
};

export function useChangeGuard(dialog: ModalDialog, locked = false): ChangeGuard {
  const discard = useModalDialog({ closesWhenWide: false });
  const opened = useRef('');
  const element = dialog.dialogProps.ref;

  useEffect(() => {
    if (dialog.open) {
      opened.current = fieldsIn(element.current);
    }
  }, [dialog.open, element]);

  const changed = useCallback((): boolean => fieldsIn(element.current) !== opened.current, [element]);

  const requestClose = (): void => {
    if (locked) {
      return;
    }
    const edit = element.current;
    if (!changed()) {
      dialog.close();
      return;
    }
    const focused = document.activeElement;
    discard.show(focused instanceof HTMLElement && edit?.contains(focused) ? focused : edit);
  };

  return {
    discard,
    requestClose,
    changed,
    discardChanges: () => {
      discard.close();
      dialog.close();
    },
    retakeSnapshot: () => {
      opened.current = fieldsIn(element.current);
    },
    dialogProps: {
      ...dialog.dialogProps,
      onKeyDown: (event) => {
        const target = event.target;
        if (
          event.key === 'Escape' &&
          target instanceof Element &&
          target.closest('dialog') === event.currentTarget
        ) {
          event.preventDefault();
          requestClose();
        }
      },
      onCancel: (event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          requestClose();
        }
      },
      onClick: (event) => {
        if (dialog.scrimClicked(event)) {
          requestClose();
        }
      },
    },
  };
}
