import { useEffect } from 'react';
import { isInDialogAbove } from './dialog-above';

export type Containing = {
  readonly contains: (node: Node) => boolean;
  readonly anchor?: () => Node | null;
};

const anchorOf = (root: Containing | null): Node | null =>
  root instanceof Node ? root : (root?.anchor?.() ?? null);

export const closestOf = (target: EventTarget | null): Element | null =>
  target instanceof Element ? target : null;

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
      if (isInDialogAbove(closestOf(event.target), anchorOf(root.current))) {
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
