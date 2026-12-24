import { useCallback, useEffect, useRef } from 'react';
import { poppedEntry, type Place } from './held-traversal';

const placeNow = (): Place => ({ url: window.location.href, index: window.navigation.currentEntry?.index });

export function useHeldTraversals(holds: () => boolean, ask: (proceed: () => void) => void): () => void {
  const held = useRef<Place | undefined>(undefined);
  const returning = useRef<number | undefined>(undefined);

  useEffect(() => {
    const hold = (event: PopStateEvent): void => {
      const popped = poppedEntry(returning.current, held.current, placeNow(), holds());
      returning.current = undefined;
      if (popped.answer === 'pass') {
        return;
      }
      event.stopImmediatePropagation();
      if (popped.answer === 'return') {
        returning.current = popped.moved;
        window.history.go(-popped.moved);
        return;
      }
      ask(() => {
        window.history.go(popped.moved);
      });
    };
    window.addEventListener('popstate', hold, true);
    return () => {
      window.removeEventListener('popstate', hold, true);
    };
  }, [holds, ask]);

  return useCallback((): void => {
    held.current = placeNow();
  }, []);
}
