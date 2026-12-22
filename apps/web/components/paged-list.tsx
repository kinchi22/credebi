'use client';

import { useTranslations } from 'next-intl';
import { type PagedListEnd } from '@repo/contracts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { reloadOf } from './paged-reload';
import { DANGER_TEXT } from './text-classes';

export type PagedLoad<Item> =
  | {
      readonly outcome: 'loaded';
      readonly entries: readonly Item[];
      readonly end: PagedListEnd;
      readonly matchCount?: number;
    }
  | { readonly outcome: 'failed' };

export type PagedListProps<Item extends { readonly id: string }, Cursor> = {
  readonly entries: readonly Item[];
  readonly end: PagedListEnd;
  readonly matchCount?: number | undefined;
  readonly missedRefreshes?: number | undefined;
  readonly cursorOf: (item: Item) => Cursor;
  readonly loadMore: (after: Cursor, shown: number) => Promise<PagedLoad<Item>>;
  readonly reread: (through: Cursor) => Promise<PagedLoad<Item>>;
  readonly endMessage: (shown: readonly Item[]) => ReactNode;
  readonly limitAnnouncement: (shown: readonly Item[]) => string;
  readonly render: (entries: readonly Item[], footer: ReactNode, matchCount: number | undefined) => ReactNode;
};

function countAfter(
  earlier: number | undefined,
  read: { readonly end: PagedListEnd; readonly matchCount?: number | undefined },
  shown: number,
): number | undefined {
  if (earlier === undefined) {
    return undefined;
  }
  if (read.end === 'end') {
    return shown;
  }
  return read.matchCount ?? earlier;
}

type Phase = 'idle' | 'loading' | 'failed' | 'rereading' | 'rereadFailed';

type Announcement = 'none' | 'loaded' | 'limit';

export function PagedList<Item extends { readonly id: string }, Cursor>({
  entries: first,
  end: firstEnd,
  matchCount: firstMatchCount,
  missedRefreshes = 0,
  cursorOf,
  loadMore,
  reread,
  endMessage,
  limitAnnouncement,
  render,
}: PagedListProps<Item, Cursor>): ReactNode {
  const t = useTranslations();
  const served = useMemo(() => ({ first, missedRefreshes }), [first, missedRefreshes]);
  const servedInitially = useRef(served);
  const shownRef = useRef(first);
  const [entries, setEntries] = useState(first);
  const [end, setEnd] = useState(firstEnd);
  const [matchCount, setMatchCount] = useState(firstMatchCount);
  const [phase, setPhase] = useState<Phase>('idle');
  const [announcement, setAnnouncement] = useState<Announcement>('none');
  const current = useRef(served);
  const reloaded = useRef(served);
  const button = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    shownRef.current = entries;
  }, [entries]);

  const answer = useCallback(
    async (through: Item): Promise<PagedLoad<Item>> => {
      const settle = async (read: () => Promise<PagedLoad<Item>>): Promise<PagedLoad<Item>> => {
        try {
          return await read();
        } catch {
          return { outcome: 'failed' };
        }
      };
      const firstRead = await settle(() => reread(cursorOf(through)));
      if (
        current.current !== served ||
        firstRead.outcome === 'failed' ||
        firstRead.entries.length > 0 ||
        firstRead.end !== 'more'
      ) {
        return firstRead;
      }
      const next = await settle(() => loadMore(cursorOf(through), 0));
      return next.outcome === 'loaded' && next.matchCount === undefined && firstRead.matchCount !== undefined
        ? { ...next, matchCount: firstRead.matchCount }
        : next;
    },
    [served, reread, loadMore, cursorOf],
  );

  const reload = useCallback(async (): Promise<void> => {
    const justArrived = reloaded.current !== served;
    reloaded.current = served;
    const next = reloadOf(shownRef.current, { justArrived, missedRefreshes: served.missedRefreshes });
    if (next.kind === 'stay-empty') {
      return;
    }
    if (next.kind === 'show-served') {
      inFlight.current = false;
      setEntries(first);
      setEnd(firstEnd);
      setMatchCount(firstMatchCount);
      setPhase('idle');
      setAnnouncement('none');
      return;
    }
    inFlight.current = true;
    setPhase('rereading');
    setAnnouncement('none');
    const result = await answer(next.through);
    if (current.current !== served) {
      return;
    }
    inFlight.current = false;
    if (result.outcome === 'failed') {
      setPhase('rereadFailed');
      return;
    }
    setEntries(result.entries);
    setEnd(result.end);
    setMatchCount((earlier) => countAfter(earlier, result, result.entries.length));
    setPhase('idle');
  }, [served, first, firstEnd, firstMatchCount, answer]);

  useEffect(() => {
    current.current = served;
    if (servedInitially.current !== served) {
      void reload();
    }
  }, [served, reload]);

  const last = entries.at(-1);

  const load = useCallback(async (): Promise<void> => {
    if (last === undefined || inFlight.current) {
      return;
    }
    inFlight.current = true;
    const started = current.current;
    setPhase('loading');
    setAnnouncement('none');
    let loaded: PagedLoad<Item>;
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
    const ids = new Set(entries.map((entry) => entry.id));
    const merged = [...entries, ...fetched.filter((entry) => !ids.has(entry.id))];
    setEntries(merged);
    setEnd(loaded.end);
    setMatchCount((earlier) => countAfter(earlier, { end: loaded.end }, merged.length));
    setPhase('idle');
    setAnnouncement(loaded.end === 'limit' ? 'limit' : 'loaded');
  }, [last, loadMore, entries, cursorOf]);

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
          ? limitAnnouncement(entries)
          : announcement === 'loaded'
            ? t('entryList.loaded')
            : '';

  return render(
    entries,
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
      {end === 'limit' ? endMessage(entries) : null}
      <p role="status" className={phase === 'failed' || phase === 'rereadFailed' ? `mt-2 ${DANGER_TEXT}` : 'sr-only'}>
        {status}
      </p>
    </>,
    matchCount,
  );
}
