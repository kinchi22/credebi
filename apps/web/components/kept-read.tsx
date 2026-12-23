'use client';

import { type ReactNode } from 'react';
import { type SectionRead } from './held-read';
import { SectionFailure } from './section-error-boundary';
import { useHeldRead } from './use-held-read';
import { useSectionRetry } from './use-section-retry';

export type KeptReadProps<Data> = {
  readonly read: SectionRead<Data>;
  readonly name: string;
  readonly children: (data: Data, missedRefreshes: number) => ReactNode;
};

export function KeptRead<Data>({ read, name, children }: KeptReadProps<Data>): ReactNode {
  const { data, missedRefreshes } = useHeldRead(read);
  const retry = useSectionRetry();
  return data === undefined ? <SectionFailure name={name} retry={retry} /> : children(data, missedRefreshes);
}
