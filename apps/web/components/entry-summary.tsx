import { type PostedEntry } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { type ReactNode } from 'react';
import { formatAmount } from './amount';

export function EntrySummary({ entry }: { readonly entry: PostedEntry }): ReactNode {
  return (
    <p className={`flex items-baseline gap-x-3 border-y border-border py-2 ${typeClasses['body-sm']}`}>
      <time dateTime={entry.entryDate} className={`${typeClasses.date} shrink-0 text-text-muted`}>
        {entry.entryDate}
      </time>{' '}
      <span className="flex min-w-0 grow flex-wrap items-baseline gap-x-2">
        {entry.title === '' ? null : (
          <>
            <span className="font-semibold wrap-anywhere">{entry.title}</span>{' '}
          </>
        )}
        <span className="min-w-0 wrap-anywhere text-text-muted">{entry.memo}</span>
      </span>{' '}
      <span className={`shrink-0 ${typeClasses.figure} font-medium`}>
        {formatAmount(entry.total)}
      </span>
    </p>
  );
}
