import { useCallback, useEffect, useRef } from 'react';
import { leavesTo } from './link-click';

type Held = {
  readonly url: string;
  readonly index: number | undefined;
};

const entryIndex = (): number | undefined =>
  'navigation' in window ? window.navigation.currentEntry?.index : undefined;

export function useHeldTraversals(holds: () => boolean, ask: (proceed: () => void) => void): () => void {
  const held = useRef<Held | undefined>(undefined);
  const returning = useRef<number | undefined>(undefined);
  const passing = useRef(false);

  useEffect(() => {
    const hold = (event: PopStateEvent): void => {
      const delta = returning.current;
      if (delta !== undefined) {
        returning.current = undefined;
        event.stopImmediatePropagation();
        ask(() => {
          passing.current = true;
          window.history.go(delta);
        });
        return;
      }
      const from = held.current;
      if (passing.current || !holds() || from === undefined || !leavesTo(from.url, window.location.href)) {
        passing.current = false;
        return;
      }
      const to = entryIndex();
      const moved = from.index === undefined || to === undefined ? -1 : to - from.index;
      event.stopImmediatePropagation();
      returning.current = moved;
      window.history.go(-moved);
    };
    window.addEventListener('popstate', hold, true);
    return () => {
      window.removeEventListener('popstate', hold, true);
    };
  }, [holds, ask]);

  return useCallback((): void => {
    held.current = { url: window.location.href, index: entryIndex() };
  }, []);
}
