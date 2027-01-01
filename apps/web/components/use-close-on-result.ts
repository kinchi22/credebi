import { startTransition, useCallback, useLayoutEffect, useState } from 'react';

export function useCloseOnResult(close: () => void): () => void {
  const [resultShown, setResultShown] = useState(false);

  useLayoutEffect(() => {
    if (resultShown) close();
  }, [resultShown, close]);

  return useCallback(() => {
    startTransition(() => {
      setResultShown(true);
    });
  }, []);
}
