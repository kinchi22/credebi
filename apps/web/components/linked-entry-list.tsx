'use client';

import { type ReactNode } from 'react';
import { accountSearchPath } from '../server/return-path';
import { EntryList, type EntryListProps } from './entry-list';

export function LinkedEntryList(props: Omit<EntryListProps, 'accountHref'>): ReactNode {
  return <EntryList {...props} accountHref={accountSearchPath} />;
}
