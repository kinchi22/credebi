'use client';

import { type ReactNode } from 'react';
import { LoadingIndicator } from './loading-indicator';
import { useHydrated } from './use-hydrated';

export function HeldUntilHydrated({ children }: { readonly children: ReactNode }): ReactNode {
  const hydrated = useHydrated();

  return (
    <>
      <div inert={!hydrated} className="contents">
        {children}
      </div>
      {hydrated ? null : <LoadingIndicator className="bg-surface/70" />}
    </>
  );
}
