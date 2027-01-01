'use client';

import { useTranslations } from 'next-intl';
import { type PagedListEnd } from '@repo/contracts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { ListReadAgainContext } from './use-list-read-again';
import {
  openPagedList,
  pagedListAsServed,
  pagedListAfter,
  pagedListView,
  type PagedEvent,
  type PagedListView,
  type PagedLoad,
  type PagedRead,
} from './paged-list-state';
import { DANGER_TEXT } from './text-classes';
import { useReadAgainWaiters } from './use-read-again-waiters';

export type { PagedLoad };

export type PagedListProps<Item extends { readonly id: string }, Cursor> = {
  readonly entries: readonly Item[];
  readonly end: PagedListEnd;
  readonly matchCount?: number | undefined;
  readonly missedRefreshes?: number | undefined;
  readonly whenMissedWhileEmpty?: ReactNode;
  readonly cursorOf: (item: Item) => Cursor;
  readonly loadMore: (after: Cursor, shown: number) => Promise<PagedLoad<Item>>;
  readonly reread: (through: Cursor) => Promise<PagedLoad<Item>>;
  readonly endMessage: (shown: readonly Item[]) => ReactNode;
  readonly limitAnnouncement: (shown: readonly Item[]) => string;
  readonly render: (entries: readonly Item[], footer: ReactNode, matchCount: number | undefined) => ReactNode;
};

const CONTROL_COPY = {
  loading: 'entryList.loading',
  retry: 'entryList.retry',
  'show-more': 'entryList.showMore',
} as const satisfies Record<NonNullable<PagedListView['control']>['label'], string>;

async function answerOf<Item extends { readonly id: string }, Cursor>(
  read: PagedRead<Item>,
  { cursorOf, loadMore, reread }: Pick<PagedListProps<Item, Cursor>, 'cursorOf' | 'loadMore' | 'reread'>,
): Promise<PagedLoad<Item>> {
  try {
    return await (read.kind === 'reread'
      ? reread(cursorOf(read.through))
      : loadMore(cursorOf(read.after), read.shown.length));
  } catch {
    return { outcome: 'failed' };
  }
}

export function PagedList<Item extends { readonly id: string }, Cursor>({
  entries,
  end,
  matchCount,
  missedRefreshes = 0,
  whenMissedWhileEmpty,
  cursorOf,
  loadMore,
  reread,
  endMessage,
  limitAnnouncement,
  render,
}: PagedListProps<Item, Cursor>): ReactNode {
  const t = useTranslations();
  const [state, setState] = useState(() => openPagedList({ entries, end, matchCount, missedRefreshes }));
  const latest = useRef(state);
  const button = useRef<HTMLButtonElement>(null);
  const awaitReadAgain = useReadAgainWaiters(state, latest);

  const send = useCallback(
    function send(event: PagedEvent<Item>): void {
      const step = pagedListAfter(latest.current, event);
      latest.current = step.state;
      setState(step.state);
      const { read } = step;
      if (read !== undefined) {
        void answerOf(read, { cursorOf, loadMore, reread }).then((answer) => {
          send({ kind: 'answered', read, answer });
        });
      }
    },
    [cursorOf, loadMore, reread],
  );

  useEffect(() => {
    send({ kind: 'rerun', served: { entries, end, matchCount, missedRefreshes } });
  }, [entries, end, matchCount, missedRefreshes, send]);

  const drawn = pagedListAsServed(state, { entries, end, matchCount, missedRefreshes });
  const view = pagedListView(drawn);

  useEffect(() => {
    const control = button.current;
    if (control === null || !view.loadsInView) {
      return undefined;
    }
    const observer = new IntersectionObserver((observed) => {
      if (observed.some((observation) => observation.isIntersecting)) {
        send({ kind: 'in-view' });
      }
    });
    observer.observe(control);
    return () => {
      observer.disconnect();
    };
  }, [view.loadsInView, drawn.shown, send]);

  const status = {
    loading: () => t('entryList.loadingAnnouncement'),
    failed: () => t('entryList.failed'),
    limit: () => limitAnnouncement(drawn.shown),
    loaded: () => t('entryList.loaded'),
    none: () => '',
  }[view.status]();

  if (drawn.missedWhileEmpty && whenMissedWhileEmpty !== undefined) {
    return whenMissedWhileEmpty;
  }

  return (
    <ListReadAgainContext value={awaitReadAgain}>
      {render(
        drawn.shown,
        <>
          {view.control === undefined ? null : (
            <button
              ref={button}
              type="button"
              disabled={view.control.disabled}
              onClick={() => {
                send({ kind: 'activate' });
              }}
              className={`mt-4 ${BUTTON}`}
            >
              {t(CONTROL_COPY[view.control.label])}
            </button>
          )}
          {view.limitMessage ? endMessage(drawn.shown) : null}
          <p role="status" className={view.status === 'failed' ? `mt-2 ${DANGER_TEXT}` : 'sr-only'}>
            {status}
          </p>
        </>,
        drawn.matchCount,
      )}
    </ListReadAgainContext>
  );
}
