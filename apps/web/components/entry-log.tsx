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
import { CheckIcon } from '@repo/ui';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

function QuietSelect({ onClick }: { readonly onClick: () => void }): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mr-2 inline-flex h-8 items-center gap-1.5 rounded-control px-2 ${typeClasses['body-sm']} font-medium text-text-muted hover:bg-surface-hover hover:text-text`}
    >
      <span className="inline-flex size-4 items-center justify-center rounded-full ring-[1.5px] ring-current">
        <span className="flex scale-75"><CheckIcon /></span>
      </span>
      Select
    </button>
  );
}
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
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeading(document.getElementById('entries-heading-actions'));
  }, []);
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
          {variant === 'B3' && !selection.selecting && heading !== null
            ? createPortal(<QuietSelect onClick={selection.start} />, heading)
            : null}
          <EntryList
            entries={shown}
            controls={controls}
            accountHref={accountSearchPath}
            footer={footer}
            selection={selection.selecting ? { variant: 'B', selected: selection.selected, toggle: selection.toggle } : undefined}
            startWith={variant === 'B2' || variant === 'B4' ? selection.startWith : undefined}
            startBy={variant === 'B4' ? 'row' : 'icon'}
            toolbar={
              variant === 'B1' ? (
                <div className={`mb-1 flex items-center justify-between border-b border-border pb-2 ${typeClasses['body-sm']} text-text-muted`}>
                  <span>
                    {selection.selecting ? `${String(selection.selected.size)} of ${String(shown.length)} selected` : `Latest ${String(shown.length)} entries`}
                  </span>
                  {selection.selecting ? null : <QuietSelect onClick={selection.start} />}
                </div>
              ) : undefined
            }
          />
          <SelectionPrototype variant={variant} chart={controls.chart} loaded={shown} selection={selection} />
        </>
      )}
    />
  );
}
