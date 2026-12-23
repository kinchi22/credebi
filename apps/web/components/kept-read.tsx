'use client';

import { useRouter } from 'next/navigation';
import { startTransition, type ReactNode } from 'react';
import { type SectionRead } from '../server/section-read';
import { SectionFailure } from './section-error-boundary';
import { useHeldRead } from './use-held-read';

export function MissedSection({ name }: { readonly name: string }): ReactNode {
  const router = useRouter();
  return (
    <SectionFailure
      name={name}
      retry={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
    />
  );
}

export type KeptReadProps<Data> = {
  readonly read: SectionRead<Data>;
  readonly name: string;
  readonly children: (data: Data, missedRefreshes: number) => ReactNode;
};

export function KeptRead<Data>({ read, name, children }: KeptReadProps<Data>): ReactNode {
  const { data, missedRefreshes } = useHeldRead(read);
  return data === undefined ? <MissedSection name={name} /> : children(data, missedRefreshes);
}
