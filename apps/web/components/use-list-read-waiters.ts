import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { type WatchListRead } from './use-watch-list-read';
import { pagedListReadAgainSince, type PagedListState, type ServedPage } from './paged-list-state';

type Waiter<Item> = {
  readonly since: ServedPage<Item>;
  readonly done: () => void;
};

export function useListReadWaiters<Item>(
  state: PagedListState<Item>,
  latest: RefObject<PagedListState<Item>>,
): WatchListRead {
  const waiters = useRef(new Set<Waiter<Item>>());

  useLayoutEffect(() => {
    for (const waiter of waiters.current) {
      if (pagedListReadAgainSince(state, waiter.since)) {
        waiters.current.delete(waiter);
        waiter.done();
      }
    }
  }, [state]);

  useEffect(() => {
    const waiting = waiters.current;
    return () => {
      for (const waiter of waiting) {
        waiter.done();
      }
      waiting.clear();
    };
  }, []);

  return useCallback(
    () =>
      new Promise<void>((done) => {
        waiters.current.add({ since: latest.current.served, done });
      }),
    [latest],
  );
}
