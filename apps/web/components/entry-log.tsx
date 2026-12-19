'use client';

import { useTranslations } from 'next-intl';
import { type EntryLogCursorInput, type LoggedEntry, type PagedListEnd } from '@repo/contracts';
import { type ReactNode } from 'react';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { SelectableEntryList } from './selectable-entry-list';
import { PagedList, type PagedLoad } from './paged-list';
import { typeClasses } from '@repo/ui/type-classes';
import { GuardedLink } from './guarded-link';
import { ENTRY_SEARCH_PATH } from '../server/return-path';
import { LINK } from './text-classes';

export type EntryLogLoad = PagedLoad<LoggedEntry>;

export type LoadEntryLogAction = (after: EntryLogCursorInput, shown: number) => Promise<EntryLogLoad>;

export type RereadEntryLogAction = (through: EntryLogCursorInput) => Promise<EntryLogLoad>;

export type EntryLogProps = {
  readonly entries: readonly LoggedEntry[];
  readonly end: PagedListEnd;
  readonly limit: number;
  readonly controls: EntryControls;
  readonly loadMore: LoadEntryLogAction;
  readonly reread: RereadEntryLogAction;
  readonly deleteEntries: DeleteEntriesAction;
};

const cursorOf = (entry: LoggedEntry): EntryLogCursorInput => ({ enteredAt: entry.enteredAt, id: entry.id });

export function EntryLog({ entries, end, limit, controls, loadMore, reread, deleteEntries }: EntryLogProps): ReactNode {
  const t = useTranslations();
  return (
    <PagedList
      entries={entries}
      end={end}
      cursorOf={cursorOf}
      loadMore={loadMore}
      reread={reread}
      limitAnnouncement={() => t('entryList.limitReached', { limit: String(limit) })}
      endMessage={() => (
        <p className={`mt-4 ${typeClasses['body-sm']}`}>
          {t.rich('entryList.limitMessage', {
            limit: String(limit),
            search: (chunks) => (
              <GuardedLink href={ENTRY_SEARCH_PATH} className={LINK}>
                {chunks}
              </GuardedLink>
            ),
          })}
        </p>
      )}
      render={(shown, footer) => (
        <SelectableEntryList
          entries={shown}
          controls={controls}
          footer={footer}
          deleteEntries={deleteEntries}
        />
      )}
    />
  );
}
