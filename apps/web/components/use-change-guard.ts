import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type SyntheticEvent,
} from 'react';
import { useHeldOpen } from './use-held-open';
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

export type InputReader = (form: HTMLFormElement) => unknown;

const submittedFields: InputReader = (form) => [...new FormData(form)];

export function useChangeGuard(
  dialog: ModalDialog,
  locked = false,
  readInput: InputReader = submittedFields,
): ChangeGuard {
  const discard = useModalDialog({ closesWhenWide: false });
  const opened = useRef('');
  const element = dialog.dialogProps.ref;
  useHeldOpen(dialog, locked);

  const fieldsIn = useCallback(
    (container: HTMLDialogElement | null): string => {
      const form = container?.querySelector('form');
      return form ? JSON.stringify(readInput(form)) : '';
    },
    [readInput],
  );

  useEffect(() => {
    if (dialog.open) {
      opened.current = fieldsIn(element.current);
    }
  }, [dialog.open, element, fieldsIn]);

  const changed = useCallback((): boolean => fieldsIn(element.current) !== opened.current, [element, fieldsIn]);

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
      if (!locked) {
        dialog.close();
      }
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
