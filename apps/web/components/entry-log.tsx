'use client';

import { useTranslations } from 'next-intl';
import { type EntryLogCursorInput, type EntryLogEnd, type LoggedEntry } from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { EntryList, type EntryControls } from './entry-list';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { ENTRY_SEARCH_PATH } from '../server/return-path';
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

type Phase = 'idle' | 'loading' | 'failed';

type Announcement = 'none' | 'loaded' | 'limit';

const cursorOf = (entry: LoggedEntry): EntryLogCursorInput => ({ enteredAt: entry.enteredAt, id: entry.id });

export function EntryLog({ entries: first, end: firstEnd, limit, controls, loadMore, reread }: EntryLogProps): ReactNode {
  const t = useTranslations();
  const initial = useRef(first);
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

  useEffect(() => {
    current.current = first;
    inFlight.current = false;
    if (initial.current === first) {
      return undefined;
    }
    const through = shownRef.current.at(-1);
    if (through === undefined) {
      setEntries(first);
      setEnd(firstEnd);
      setPhase('idle');
      setAnnouncement('none');
      return undefined;
    }
    let superseded = false;
    const run = async (): Promise<void> => {
      let result: EntryLogLoad;
      try {
        result = await reread(cursorOf(through));
      } catch {
        result = { outcome: 'failed' };
      }
      if (superseded) {
        return;
      }
      setEntries(result.outcome === 'loaded' ? result.entries : first);
      setEnd(result.outcome === 'loaded' ? result.end : firstEnd);
      setPhase('idle');
      setAnnouncement('none');
    };
    void run();
    return () => {
      superseded = true;
    };
  }, [first, firstEnd, reread]);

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
    phase === 'loading' ? t('entryList.loading') : phase === 'failed' ? t('entryList.retry') : t('entryList.showMore');
  const status =
    phase === 'loading'
      ? t('entryList.loadingAnnouncement')
      : phase === 'failed'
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
      footer={
        <>
          {end === 'more' ? (
            <button
              ref={button}
              type="button"
              disabled={phase === 'loading'}
              onClick={() => {
                void load();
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
          <p role="status" className={phase === 'failed' ? `mt-2 ${DANGER_TEXT}` : 'sr-only'}>
            {status}
          </p>
        </>
      }
    />
  );
}
