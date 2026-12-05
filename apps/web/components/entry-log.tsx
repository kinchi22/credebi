'use client';

import { useTranslations } from 'next-intl';
import { type EntryLogCursorInput, type EntryLogEnd, type LoggedEntry } from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { EntryList, type EntryControls } from './entry-list';
import { DANGER_TEXT } from './text-classes';

export type EntryLogLoad =
  | { readonly outcome: 'loaded'; readonly entries: readonly LoggedEntry[]; readonly end: EntryLogEnd }
  | { readonly outcome: 'failed' };

export type LoadEntryLogAction = (after: EntryLogCursorInput) => Promise<EntryLogLoad>;

export type EntryLogProps = {
  readonly entries: readonly LoggedEntry[];
  readonly end: EntryLogEnd;
  readonly controls: EntryControls;
  readonly loadMore: LoadEntryLogAction;
};

type Phase = 'idle' | 'loading' | 'failed';

type Announcement = 'none' | 'loaded';

const cursorOf = (entry: LoggedEntry): EntryLogCursorInput => ({ enteredAt: entry.enteredAt, id: entry.id });

export function EntryLog({ entries: first, end: firstEnd, controls, loadMore }: EntryLogProps): ReactNode {
  const t = useTranslations();
  const [shownFrom, setShownFrom] = useState(first);
  const [entries, setEntries] = useState(first);
  const [end, setEnd] = useState(firstEnd);
  const [phase, setPhase] = useState<Phase>('idle');
  const [announcement, setAnnouncement] = useState<Announcement>('none');
  const current = useRef(first);
  const button = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);

  if (shownFrom !== first) {
    setShownFrom(first);
    setEntries(first);
    setEnd(firstEnd);
    setPhase('idle');
    setAnnouncement('none');
  }

  useEffect(() => {
    current.current = first;
    inFlight.current = false;
  }, [first]);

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
      loaded = await loadMore(cursorOf(last));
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
    setAnnouncement('loaded');
  }, [last, loadMore]);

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
          <p role="status" className={phase === 'failed' ? `mt-2 ${DANGER_TEXT}` : 'sr-only'}>
            {status}
          </p>
        </>
      }
    />
  );
}
