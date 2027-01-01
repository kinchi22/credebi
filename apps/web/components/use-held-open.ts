import { useEffect } from 'react';

export function useHeldOpen(busy: boolean): void {
  useEffect(() => {
    if (!busy) return undefined;
    const refuseCloseRequest = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') event.preventDefault();
    };
    window.addEventListener('keydown', refuseCloseRequest, true);
    return () => {
      window.removeEventListener('keydown', refuseCloseRequest, true);
    };
  }, [busy]);
}
