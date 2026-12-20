'use client';

import { useTranslations } from 'next-intl';
import { type PagedListEnd } from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { DANGER_TEXT } from './text-classes';

export type PagedLoad<Item, Extra extends object = object> =
  | ({ readonly outcome: 'loaded'; readonly entries: readonly Item[]; readonly end: PagedListEnd } & Extra)
  | { readonly outcome: 'failed' };

export type PagedListProps<Item extends { readonly id: string }, Cursor> = {
  readonly entries: readonly Item[];
  readonly end: PagedListEnd;
  readonly cursorOf: (item: Item) => Cursor;
  readonly loadMore: (after: Cursor, shown: number) => Promise<PagedLoad<Item>>;
  readonly reread: (through: Cursor) => Promise<PagedLoad<Item>>;
  readonly endMessage: (shown: readonly Item[]) => ReactNode;
  readonly limitAnnouncement: (shown: readonly Item[]) => string;
  readonly render: (entries: readonly Item[], footer: ReactNode) => ReactNode;
};

type Phase = 'idle' | 'loading' | 'failed' | 'rereading' | 'rereadFailed';

type Announcement = 'none' | 'loaded' | 'limit';

export function PagedList<Item extends { readonly id: string }, Cursor>({
  entries: first,
  end: firstEnd,
  cursorOf,
  loadMore,
  reread,
  endMessage,
  limitAnnouncement,
  render,
}: PagedListProps<Item, Cursor>): ReactNode {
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
        current.current !== first ||
        firstRead.outcome === 'failed' ||
        firstRead.entries.length > 0 ||
        firstRead.end !== 'more'
      ) {
        return firstRead;
      }
      return settle(() => loadMore(cursorOf(through), 0));
    },
    [first, reread, loadMore, cursorOf],
  );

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
    const result = await answer(through);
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
  }, [first, firstEnd, answer]);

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
    setEntries((shown) => {
      const ids = new Set(shown.map((entry) => entry.id));
      return [...shown, ...fetched.filter((entry) => !ids.has(entry.id))];
    });
    setEnd(loaded.end);
    setPhase('idle');
    setAnnouncement(loaded.end === 'limit' ? 'limit' : 'loaded');
  }, [last, loadMore, entries.length, cursorOf]);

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
  );
}
