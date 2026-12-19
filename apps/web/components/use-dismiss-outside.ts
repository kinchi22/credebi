import { useEffect } from 'react';

export type Containing = {
  readonly contains: (node: Node) => boolean;
};

export function isInDialogAbove(target: EventTarget | null, root: Node | null): boolean {
  if (!(target instanceof Element) || root === null) {
    return false;
  }
  const dialog = target.closest('dialog');
  return dialog !== null && !dialog.contains(root);
}

export function useDismissOutside(
  open: boolean,
  root: { readonly current: Containing | null },
  dismiss: () => void,
): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const dismissOutside = (event: PointerEvent): void => {
      if (isInDialogAbove(event.target, root.current instanceof Node ? root.current : null)) {
        return;
      }
      if (event.target instanceof Node && root.current?.contains(event.target) !== true) {
        dismiss();
      }
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
    };
  }, [open, root, dismiss]);
}
