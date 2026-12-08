'use client';

import { useTranslations } from 'next-intl';
import { type EntryLogCursorInput, type EntryLogEnd, type LoggedEntry } from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { EntryList, type EntryControls } from './entry-list';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { ENTRY_SEARCH_PATH, accountSearchPath } from '../server/return-path';
import { DANGER_TEXT, LINK } from './text-classes';

export type EntryLogLoad =
  | { readonly outcome: 'loaded'; readonly entries: readonly LoggedEntry[]; readonly end: EntryLogEnd }
  | { readonly outcome: 'failed' };

export type LoadEntryLogAction = (after: EntryLogCursorInput, shown: number) => Promise<EntryLogLoad>;

export type RereadEntryLogAction = (through: EntryLogCursorInput) => Promise<EntryLogLoad>;

export type EntryLogProps = {
  readonly entries: readonly LoggedEntry[];
  readonly end: EntryLogEnd;
  readonly limit: number;
  readonly controls: EntryControls;
  readonly loadMore: LoadEntryLogAction;
  readonly reread: RereadEntryLogAction;
};

type Phase = 'idle' | 'loading' | 'failed' | 'rereading' | 'rereadFailed';

type Announcement = 'none' | 'loaded' | 'limit';

const cursorOf = (entry: LoggedEntry): EntryLogCursorInput => ({ enteredAt: entry.enteredAt, id: entry.id });

export function EntryLog({ entries: first, end: firstEnd, limit, controls, loadMore, reread }: EntryLogProps): ReactNode {
  const t = useTranslations();
  const servedFirst = useRef(first);
  const shownRef = useRef(first);
  const [entries, setEntries] = useState(first);
  const [end, setEnd] = useState(firstEnd);
  const [phase, setPhase] = useState<Phase>('idle');
  const [announcement, setAnnouncement] = useState<Announcement>('none');
  const current = useRef(first);
  const button = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    shownRef.current = entries;
  }, [entries]);

  const reload = useCallback(async (): Promise<void> => {
    const through = shownRef.current.at(-1);
    if (through === undefined) {
      inFlight.current = false;
      setEntries(first);
      setEnd(firstEnd);
      setPhase('idle');
      setAnnouncement('none');
      return;
    }
    inFlight.current = true;
    setPhase('rereading');
    setAnnouncement('none');
    let result: EntryLogLoad;
    try {
      result = await reread(cursorOf(through));
    } catch {
      result = { outcome: 'failed' };
    }
    if (current.current !== first) {
      return;
    }
    inFlight.current = false;
    if (result.outcome === 'failed') {
      setPhase('rereadFailed');
      return;
    }
    setEntries(result.entries);
    setEnd(result.end);
    setPhase('idle');
  }, [first, firstEnd, reread]);

  useEffect(() => {
    current.current = first;
    if (servedFirst.current !== first) {
      void reload();
    }
  }, [first, reload]);

  const last = entries.at(-1);

  const load = useCallback(async (): Promise<void> => {
    if (last === undefined || inFlight.current) {
      return;
    }
    inFlight.current = true;
    const started = current.current;
    setPhase('loading');
    setAnnouncement('none');
    let loaded: EntryLogLoad;
    try {
      loaded = await loadMore(cursorOf(last), entries.length);
    } catch {
      loaded = { outcome: 'failed' };
    }
    if (current.current !== started) {
      return;
    }
    inFlight.current = false;
    if (loaded.outcome === 'failed') {
      setPhase('failed');
      return;
    }
    const fetched = loaded.entries;
    setEntries((shown) => {
      const ids = new Set(shown.map((entry) => entry.id));
      return [...shown, ...fetched.filter((entry) => !ids.has(entry.id))];
    });
    setEnd(loaded.end);
    setPhase('idle');
    setAnnouncement(loaded.end === 'limit' ? 'limit' : 'loaded');
  }, [last, loadMore, entries.length]);

  useEffect(() => {
    const control = button.current;
    if (control === null || phase !== 'idle' || end !== 'more') {
      return undefined;
    }
    const observer = new IntersectionObserver((observed) => {
      if (observed.some((observation) => observation.isIntersecting)) {
        void load();
      }
    });
    observer.observe(control);
    return () => {
      observer.disconnect();
    };
  }, [phase, end, load]);

  const label =
    phase === 'loading' || phase === 'rereading'
      ? t('entryList.loading')
      : phase === 'failed' || phase === 'rereadFailed'
        ? t('entryList.retry')
        : t('entryList.showMore');
  const status =
    phase === 'loading' || phase === 'rereading'
      ? t('entryList.loadingAnnouncement')
      : phase === 'failed' || phase === 'rereadFailed'
        ? t('entryList.failed')
        : announcement === 'limit'
          ? t('entryList.limitReached', { limit: String(limit) })
          : announcement === 'loaded'
            ? t('entryList.loaded')
            : '';

  return (
    <EntryList
      entries={entries}
      controls={controls}
      accountHref={accountSearchPath}
      footer={
        <>
          {end === 'more' || phase === 'rereadFailed' ? (
            <button
              ref={button}
              type="button"
              disabled={phase === 'loading' || phase === 'rereading'}
              onClick={() => {
                void (phase === 'rereadFailed' ? reload() : load());
              }}
              className={`mt-4 ${BUTTON}`}
            >
              {label}
            </button>
          ) : null}
          {end === 'limit' ? (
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
          ) : null}
          <p role="status" className={phase === 'failed' || phase === 'rereadFailed' ? `mt-2 ${DANGER_TEXT}` : 'sr-only'}>
            {status}
          </p>
        </>
      }
    />
  );
}
