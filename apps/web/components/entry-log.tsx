'use client';

import { useTranslations } from 'next-intl';
import { type EntryLogCursorInput, type LoggedEntry, type PagedListEnd } from '@repo/contracts';
import { type ReactNode } from 'react';
import { EntryList, type EntryControls } from './entry-list';
import { PagedList, type PagedLoad } from './paged-list';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { ENTRY_SEARCH_PATH, accountSearchPath } from '../server/return-path';
import { LINK } from './text-classes';
import { useSearchParams } from 'next/navigation';
import { BUTTON } from './control-classes';
import { SelectionPrototype, useSelection, variantOf } from './select-prototype';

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
};

const cursorOf = (entry: LoggedEntry): EntryLogCursorInput => ({ enteredAt: entry.enteredAt, id: entry.id });

export function EntryLog({ entries, end, limit, controls, loadMore, reread }: EntryLogProps): ReactNode {
  const t = useTranslations();
  const variant = variantOf(useSearchParams().get('variant'));
  const selection = useSelection();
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
              <Link href={ENTRY_SEARCH_PATH} className={LINK}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
      render={(shown, footer) => (
        <>
          <div className="mb-2 flex justify-end">
            {selection.selecting ? null : (
              <button type="button" onClick={selection.start} className={BUTTON}>
                Select
              </button>
            )}
          </div>
          <EntryList
            entries={shown}
            controls={controls}
            accountHref={accountSearchPath}
            footer={footer}
            selection={selection.selecting ? { variant, selected: selection.selected, toggle: selection.toggle } : undefined}
          />
          <SelectionPrototype variant={variant} chart={controls.chart} loaded={shown} selection={selection} />
        </>
      )}
    />
  );
}
