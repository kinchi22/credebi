import { describe, expect, it } from 'vitest';
import {
  pagedListAfter,
  pagedListView,
  openPagedList,
  pagedListAsServed,
  pagedListReadAgainSince,
  type PagedEvent,
  type PagedListState,
  type PagedLoad,
  type PagedRead,
  type ServedPage,
} from './paged-list-state';

type Item = { readonly id: string; readonly version?: number };

const newest: Item = { id: 'newest' };
const middle: Item = { id: 'middle' };
const oldest: Item = { id: 'oldest' };
const older: Item = { id: 'older' };

const served: ServedPage<Item> = { entries: [newest, middle], end: 'more', matchCount: 9, missedRefreshes: 0 };

type List = { state: PagedListState<Item> };

const opened = (page: ServedPage<Item> = served): List => ({ state: openPagedList(page) });

function send(list: List, event: PagedEvent<Item>): PagedRead<Item> | undefined {
  const { state, read } = pagedListAfter(list.state, event);
  list.state = state;
  return read;
}

function asked(list: List, event: PagedEvent<Item>): PagedRead<Item> {
  const read = send(list, event);
  if (read === undefined) {
    throw new Error('no read was asked for');
  }
  return read;
}

const activate = (list: List): PagedRead<Item> => asked(list, { kind: 'activate' });
const rerun = (list: List, page: ServedPage<Item>): PagedRead<Item> | undefined =>
  send(list, { kind: 'rerun', served: page });
const reloading = (list: List, page: ServedPage<Item>): PagedRead<Item> => asked(list, { kind: 'rerun', served: page });
const answer = (list: List, read: PagedRead<Item>, load: PagedLoad<Item>): PagedRead<Item> | undefined =>
  send(list, { kind: 'answered', read, answer: load });

function further(list: List, read: PagedRead<Item>, load: PagedLoad<Item>): PagedRead<Item> {
  const next = answer(list, read, load);
  if (next === undefined) {
    throw new Error('no further read was asked for');
  }
  return next;
}

const loaded = (
  entries: readonly Item[],
  end: 'more' | 'end' | 'limit' = 'more',
  matchCount?: number,
): PagedLoad<Item> => ({ outcome: 'loaded', entries, end, ...(matchCount === undefined ? {} : { matchCount }) });

const failed: PagedLoad<Item> = { outcome: 'failed' };

const changed: ServedPage<Item> = { ...served, entries: [newest] };

const shown = (list: List): readonly Item[] => list.state.shown;
const count = (list: List): number | undefined => list.state.matchCount;
const view = (list: List) => pagedListView(list.state);

const showMore = { label: 'show-more', disabled: false };
const busy = { label: 'loading', disabled: true };
const retry = { label: 'retry', disabled: false };

describe('a paged list as it mounts', () => {
  it('shows what was served and says nothing', () => {
    const list = opened();

    expect(shown(list)).toEqual([newest, middle]);
    expect(count(list)).toBe(9);
    expect(view(list)).toEqual({ control: showMore, limitMessage: false, status: 'none', loadsInView: true });
  });

  it('reads nothing when it reruns with what it mounted with', () => {
    const list = opened();

    expect(rerun(list, served)).toBeUndefined();
    expect(rerun(list, { ...served, end: 'end' })).toBeUndefined();
    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list).status).toBe('none');
  });

  it('offers no control and loads nothing in view at the end of the list', () => {
    const list = opened({ ...served, end: 'end' });

    expect(view(list)).toEqual({ control: undefined, limitMessage: false, status: 'none', loadsInView: false });
  });

  it('shows the limit message and no control at the limit', () => {
    const list = opened({ ...served, end: 'limit' });

    expect(view(list)).toEqual({ control: undefined, limitMessage: true, status: 'none', loadsInView: false });
  });
});

describe('a paged list reloading', () => {
  it('rereads through the last Entry it shows when newly served Entries arrive', () => {
    const list = opened();

    expect(reloading(list, changed)).toMatchObject({ kind: 'reread', through: middle });
    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list)).toEqual({ control: busy, limitMessage: false, status: 'loading', loadsInView: false });
  });

  it('counts a changed number of missed refreshes as newly served', () => {
    const list = opened();

    expect(reloading(list, { ...served, missedRefreshes: 1 })).toMatchObject({ kind: 'reread', through: middle });
  });

  it('rereads again when it reruns with the same served Entries after a change', () => {
    const list = opened();
    reloading(list, changed);

    expect(reloading(list, changed)).toMatchObject({ kind: 'reread', through: middle });
  });

  it('rereads through the last Entry it shows when it reruns after a missed refresh', () => {
    const list = opened();
    const missed = { ...served, missedRefreshes: 1 };
    answer(list, reloading(list, missed), loaded([older, oldest]));

    expect(reloading(list, missed)).toMatchObject({ kind: 'reread', through: oldest });
  });

  it('clears an announcement', () => {
    const list = opened();
    answer(list, activate(list), loaded([oldest]));
    answer(list, reloading(list, changed), loaded([newest]));

    expect(view(list).status).toBe('none');
  });

  it('shows newly served Entries when it shows none', () => {
    const list = opened({ entries: [], end: 'end', matchCount: 0, missedRefreshes: 0 });

    expect(rerun(list, { entries: [older], end: 'more', matchCount: 4, missedRefreshes: 0 })).toBeUndefined();
    expect(shown(list)).toEqual([older]);
    expect(count(list)).toBe(4);
    expect(view(list)).toEqual({ control: showMore, limitMessage: false, status: 'none', loadsInView: true });
  });

  it.each([1, 2])('stays empty after %i missed refreshes, so deleted Entries do not come back', (missedRefreshes) => {
    const list = opened({ entries: [], end: 'end', matchCount: 0, missedRefreshes: 0 });

    expect(rerun(list, { ...served, missedRefreshes })).toBeUndefined();
    expect(shown(list)).toEqual([]);
    expect(count(list)).toBe(0);
    expect(view(list).status).toBe('none');
  });

  const emptied = (): List => {
    const list = opened();
    answer(list, reloading(list, changed), loaded([], 'end'));
    return list;
  };

  it('stays empty when the served Entries are ones it has already reloaded', () => {
    const list = emptied();

    expect(rerun(list, changed)).toBeUndefined();
    expect(shown(list)).toEqual([]);
  });

  it('drops the failed message of a reread when it stays empty', () => {
    const list = opened();
    const first = reloading(list, changed);
    const second = reloading(list, changed);
    answer(list, first, loaded([], 'end'));
    answer(list, second, failed);

    rerun(list, changed);

    expect(view(list)).toEqual({ control: undefined, limitMessage: false, status: 'none', loadsInView: false });
  });

  it('ends idle when it stays empty with more remaining', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));
    answer(list, next, loaded([], 'more'));
    rerun(list, changed);

    expect(view(list)).toEqual({ control: showMore, limitMessage: false, status: 'none', loadsInView: true });
  });

  it('stays empty when an emptied list is retried', () => {
    const list = opened();
    const first = reloading(list, changed);
    const second = reloading(list, changed);
    answer(list, first, loaded([], 'end'));
    answer(list, second, failed);

    expect(send(list, { kind: 'activate' })).toBeUndefined();
    expect(shown(list)).toEqual([]);
    expect(view(list).status).toBe('none');
  });

  it('ends idle with nothing announced when it is emptied while a read is in flight', () => {
    const list = opened();
    const first = reloading(list, changed);
    reloading(list, changed);
    answer(list, first, loaded([], 'end'));

    rerun(list, changed);

    expect(view(list)).toEqual({ control: undefined, limitMessage: false, status: 'none', loadsInView: false });
  });
});

describe("a paged list's reread answering", () => {
  it('replaces the Entries, the end and the Match count', () => {
    const list = opened();

    answer(list, reloading(list, changed), loaded([older, oldest], 'more', 7));

    expect(shown(list)).toEqual([older, oldest]);
    expect(count(list)).toBe(7);
    expect(view(list)).toEqual({ control: showMore, limitMessage: false, status: 'none', loadsInView: true });
  });

  it('keeps the earlier Match count when the answer has none', () => {
    const list = opened();

    answer(list, reloading(list, changed), loaded([older], 'more'));

    expect(count(list)).toBe(9);
  });

  it('counts the Entries shown at the end of the list', () => {
    const list = opened();

    answer(list, reloading(list, changed), loaded([older], 'end', 7));

    expect(count(list)).toBe(1);
  });

  it('has no Match count when it was first served none', () => {
    const list = opened({ entries: [newest], end: 'more', missedRefreshes: 0 });

    answer(list, reloading(list, changed), loaded([older], 'end', 7));

    expect(count(list)).toBeUndefined();
  });

  it('takes a Match count once it shows newly served Entries', () => {
    const list = opened({ entries: [], end: 'end', missedRefreshes: 0 });

    rerun(list, served);

    expect(count(list)).toBe(9);
  });

  it('keeps the Entries and offers a retry when it fails', () => {
    const list = opened();

    answer(list, reloading(list, changed), failed);

    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list)).toEqual({ control: retry, limitMessage: false, status: 'failed', loadsInView: false });
  });

  it('retries the reread when activated after it failed', () => {
    const list = opened();
    answer(list, reloading(list, changed), failed);

    expect(activate(list)).toMatchObject({ kind: 'reread', through: middle });
    expect(view(list).control).toEqual(busy);
  });

  it('offers a retry after failing at the end of the list', () => {
    const list = opened({ ...served, end: 'end' });

    answer(list, reloading(list, { ...changed, end: 'end' }), failed);

    expect(view(list).control).toEqual(retry);
  });

  it('is dropped when something was newly served since it began', () => {
    const list = opened();
    const late = reloading(list, changed);
    reloading(list, { ...changed, missedRefreshes: 1 });

    expect(answer(list, late, loaded([older]))).toBeUndefined();
    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list).status).toBe('loading');
  });

  it('is kept when it reran with the same served Entries since it began', () => {
    const list = opened();
    const first = reloading(list, changed);
    reloading(list, { ...changed });

    answer(list, first, loaded([older]));

    expect(shown(list)).toEqual([older]);
  });

  it('loads the first page after the same Entry when no Entries answer while more remain', () => {
    const list = opened();

    const next = further(list, reloading(list, changed), loaded([], 'more', 5));

    expect(next).toMatchObject({ kind: 'first-page', after: middle, shown: [] });
    expect(shown(list)).toEqual([newest, middle]);
    expect(count(list)).toBe(9);
    expect(view(list).control).toEqual(busy);
  });

  it.each([
    ['its own Match count', loaded([older], 'more', 3), 3],
    ["the reread's Match count when it has none", loaded([older], 'more'), 5],
  ])('shows the first page with %s', (_, page, expected) => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more', 5));

    answer(list, next, page);

    expect(shown(list)).toEqual([older]);
    expect(count(list)).toBe(expected);
  });

  it('keeps the earlier Match count when neither the reread nor the first page has one', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));

    answer(list, next, loaded([older]));

    expect(count(list)).toBe(9);
  });

  it('asks for no further page when the first page is empty too', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));

    expect(answer(list, next, loaded([], 'more'))).toBeUndefined();
    expect(shown(list)).toEqual([]);
  });

  it('keeps the Entries when the first page fails', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));

    answer(list, next, failed);

    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list).control).toEqual(retry);
  });

  it('drops the first page when something was newly served meanwhile', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));
    reloading(list, served);

    answer(list, next, loaded([older]));

    expect(shown(list)).toEqual([newest, middle]);
  });

  it('starts no first page when something was newly served meanwhile', () => {
    const list = opened();
    const late = reloading(list, changed);
    reloading(list, served);

    expect(answer(list, late, loaded([], 'more'))).toBeUndefined();
  });
});

describe('a paged list loading more', () => {
  it.each([{ kind: 'activate' } as const, { kind: 'in-view' } as const])(
    'loads after the last Entry it shows on $kind',
    (event) => {
      const list = opened();

      expect(asked(list, event)).toMatchObject({ kind: 'load-more', after: middle, shown: [newest, middle] });
      expect(view(list)).toEqual({ control: busy, limitMessage: false, status: 'loading', loadsInView: false });
    },
  );

  it.each([{ kind: 'activate' } as const, { kind: 'in-view' } as const])(
    'starts nothing on $kind with an empty list or a read in flight',
    (event) => {
      const empty = opened({ entries: [], end: 'more', missedRefreshes: 0 });
      const loading = opened();
      activate(loading);
      const rereading = opened();
      reloading(rereading, changed);

      expect(send(empty, event)).toBeUndefined();
      expect(send(loading, event)).toBeUndefined();
      expect(send(rereading, event)).toBeUndefined();
      expect(view(empty).status).toBe('none');
    },
  );

  it('starts nothing from scrolling into view at the end of the list or after a failure', () => {
    const ended = opened({ ...served, end: 'end' });
    const afterFailure = opened();
    answer(afterFailure, activate(afterFailure), failed);

    expect(send(ended, { kind: 'in-view' })).toBeUndefined();
    expect(send(afterFailure, { kind: 'in-view' })).toBeUndefined();
    expect(shown(ended)).toEqual([newest, middle]);
    expect(view(afterFailure).status).toBe('failed');
  });

  it('appends the Entries it did not show and announces that they loaded', () => {
    const list = opened();

    answer(list, activate(list), loaded([{ id: 'middle', version: 2 }, oldest], 'more', 2));

    expect(shown(list)).toEqual([newest, middle, oldest]);
    expect(count(list)).toBe(9);
    expect(view(list)).toEqual({ control: showMore, limitMessage: false, status: 'loaded', loadsInView: true });
  });

  it('counts the Entries shown at the end of the list', () => {
    const list = opened();

    answer(list, activate(list), loaded([oldest], 'end'));

    expect(count(list)).toBe(3);
    expect(view(list)).toEqual({ control: undefined, limitMessage: false, status: 'loaded', loadsInView: false });
  });

  it('has no Match count when it was first served none', () => {
    const list = opened({ entries: [newest], end: 'more', missedRefreshes: 0 });

    answer(list, activate(list), loaded([oldest], 'end'));

    expect(count(list)).toBeUndefined();
  });

  it('announces the limit when it is reached', () => {
    const list = opened();

    answer(list, activate(list), loaded([oldest], 'limit'));

    expect(view(list)).toEqual({ control: undefined, limitMessage: true, status: 'limit', loadsInView: false });
  });

  it('keeps the Entries and retries the load after it failed', () => {
    const list = opened();
    answer(list, activate(list), failed);

    expect(shown(list)).toEqual([newest, middle]);
    expect(view(list)).toEqual({ control: retry, limitMessage: false, status: 'failed', loadsInView: false });
    expect(activate(list)).toMatchObject({ kind: 'load-more', after: middle });
    expect(view(list).status).toBe('loading');
  });

  it('is dropped when something was newly served since it began', () => {
    const list = opened();
    const late = activate(list);
    answer(list, reloading(list, changed), loaded([newest]));

    answer(list, late, loaded([oldest]));

    expect(shown(list)).toEqual([newest]);
    expect(view(list).status).toBe('none');
  });

  it('appends to the Entries shown when it began, though a reread answered first', () => {
    const list = opened();
    answer(list, reloading(list, changed), loaded([newest, middle]));
    const late = activate(list);
    answer(list, reloading(list, changed), loaded([older]));

    answer(list, late, loaded([oldest]));

    expect(shown(list)).toEqual([newest, middle, oldest]);
    expect(view(list).status).toBe('loaded');
  });

  it('keeps its announcement when an overlapping reread answers after it', () => {
    const list = opened();
    answer(list, reloading(list, changed), loaded([newest, middle]));
    const load = activate(list);
    const reread = reloading(list, changed);
    answer(list, load, loaded([oldest]));

    answer(list, reread, loaded([newest]));

    expect(view(list).status).toBe('loaded');
  });

  it('announces nothing when an older reread answers after a further load began', () => {
    const list = opened();
    answer(list, reloading(list, changed), loaded([newest, middle]));
    const earlier = activate(list);
    const reread = reloading(list, changed);
    answer(list, earlier, loaded([oldest]));
    activate(list);

    answer(list, reread, loaded([newest]));

    expect(view(list).status).toBe('none');
  });
});

describe('a paged list showing nothing when a render is missed', () => {
  const empty: ServedPage<Item> = { entries: [], end: 'end', missedRefreshes: 0 };
  const missedOnce: ServedPage<Item> = { ...empty, missedRefreshes: 1 };

  it('cannot say the list is empty, and reads nothing', () => {
    const list = opened(empty);

    expect(list.state.missedWhileEmpty).toBe(false);
    expect(rerun(list, missedOnce)).toBeUndefined();
    expect(list.state.missedWhileEmpty).toBe(true);
  });

  it('stays so through another missed render and a rerun with the same', () => {
    const list = opened(empty);
    rerun(list, missedOnce);
    rerun(list, missedOnce);

    expect(list.state.missedWhileEmpty).toBe(true);
    rerun(list, { ...empty, missedRefreshes: 2 });
    expect(list.state.missedWhileEmpty).toBe(true);
  });

  it('shows the Entries a later render serves', () => {
    const list = opened(empty);
    rerun(list, missedOnce);

    rerun(list, { entries: [newest], end: 'end', missedRefreshes: 0 });

    expect(list.state.missedWhileEmpty).toBe(false);
    expect(shown(list)).toEqual([newest]);
  });

  it('is not so for a list that a reread emptied after the missed render', () => {
    const list = opened();
    const read = reloading(list, { ...served, missedRefreshes: 1 });

    answer(list, read, loaded([], 'end'));

    expect(list.state.missedWhileEmpty).toBe(false);
    rerun(list, { ...served, missedRefreshes: 1 });
    expect(list.state.missedWhileEmpty).toBe(false);
  });
});

describe('a paged list as drawn when a page is served, before it has taken it in', () => {
  const empty: ServedPage<Item> = { entries: [], end: 'end', missedRefreshes: 0 };
  const missed = (): List => {
    const list = opened(empty);
    rerun(list, { ...empty, missedRefreshes: 1 });
    return list;
  };

  it.each([[[newest]], [[]]])('shows %j served after a missed render, and no longer says it was missed', (entries) => {
    const drawn = pagedListAsServed(missed().state, { entries, end: 'end', missedRefreshes: 0 });

    expect(drawn.missedWhileEmpty).toBe(false);
    expect(drawn.shown).toEqual(entries);
  });

  it('still says a render was missed when the next one is missed too', () => {
    const drawn = pagedListAsServed(missed().state, { ...empty, missedRefreshes: 2 });

    expect(drawn.missedWhileEmpty).toBe(true);
  });

  it('keeps what it shows when no render was missed', () => {
    const drawn = pagedListAsServed(opened().state, changed);

    expect(drawn.shown).toEqual([newest, middle]);
  });

  it('still reads nothing when it then takes that page in', () => {
    const list = missed();
    const filled: ServedPage<Item> = { entries: [newest], end: 'end', missedRefreshes: 0 };
    const drawn = pagedListAsServed(list.state, filled);

    expect(rerun(list, filled)).toBeUndefined();
    expect(list.state).toEqual(drawn);
  });
});

describe('a paged list emptied after a missed render, served an empty page anew', () => {
  it('can still say the list is empty while no further render is missed', () => {
    const list = opened();
    answer(list, reloading(list, { ...served, missedRefreshes: 1 }), loaded([], 'end'));

    rerun(list, { ...served, entries: [], missedRefreshes: 1 });

    expect(list.state.missedWhileEmpty).toBe(false);
  });
});

describe('a paged list announcing what a reread brought', () => {
  it.each(['more', 'end'] as const)('announces the limit when a list with end %s reaches it', (end) => {
    const list = opened({ ...served, end });

    answer(list, reloading(list, { ...changed, end }), loaded([older, newest], 'limit'));

    expect(view(list)).toEqual({ control: undefined, limitMessage: true, status: 'limit', loadsInView: false });
  });

  it('announces the limit when a retried reread reaches it', () => {
    const list = opened();
    answer(list, reloading(list, changed), failed);

    answer(list, activate(list), loaded([older, newest], 'limit'));

    expect(view(list).status).toBe('limit');
  });

  it('announces nothing when a list already at its limit is reread', () => {
    const list = opened({ ...served, end: 'limit' });

    answer(list, reloading(list, { ...changed, end: 'limit' }), loaded([older, newest], 'limit'));

    expect(view(list)).toEqual({ control: undefined, limitMessage: true, status: 'none', loadsInView: false });
  });

  it.each(['more', 'end'] as const)('announces nothing when a reread answers %s', (end) => {
    const list = opened();

    answer(list, reloading(list, changed), loaded([older], end));

    expect(view(list).status).toBe('none');
  });

  it.each([
    ['announces as loaded a first page that holds Entries', [older], 'loaded'],
    ['announces nothing for an empty first page', [], 'none'],
  ])('%s once every Entry shown is gone', (_, entries, status) => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));

    answer(list, next, loaded(entries));

    expect(view(list).status).toBe(status);
  });

  it.each(['more', 'end'] as const)(
    'no longer announces the limit when an overlapping reread then answers %s',
    (end) => {
      const list = opened();
      const first = reloading(list, changed);
      const second = reloading(list, changed);
      answer(list, first, loaded([older, newest], 'limit'));

      answer(list, second, loaded([older], end));

      expect(view(list).status).toBe('none');
      expect(view(list).limitMessage).toBe(false);
    },
  );

  it('keeps the limit announced when an overlapping reread answers it too', () => {
    const list = opened();
    const first = reloading(list, changed);
    const second = reloading(list, changed);
    answer(list, first, loaded([older, newest], 'limit'));

    answer(list, second, loaded([older, newest], 'limit'));

    expect(view(list).status).toBe('limit');
  });

  it('announces nothing when a failed reread of a list at its limit is retried', () => {
    const list = opened({ ...served, end: 'limit' });
    answer(list, reloading(list, { ...changed, end: 'limit' }), failed);

    answer(list, activate(list), loaded([older, newest], 'limit'));

    expect(view(list).status).toBe('none');
  });

  it('announces as loaded a first page that failed and was retried', () => {
    const list = opened();
    const next = further(list, reloading(list, changed), loaded([], 'more'));
    answer(list, next, failed);
    const retried = further(list, activate(list), loaded([], 'more'));

    answer(list, retried, loaded([older]));

    expect(view(list).status).toBe('loaded');
  });
});

describe('whether a paged list has been read again since a served page', () => {
  const readAgain = (list: List): boolean => pagedListReadAgainSince(list.state, served);

  it('has not while nothing newer has been served', () => {
    expect(readAgain(opened())).toBe(false);
  });

  it('has not while the newer page is still being reread', () => {
    const list = opened();

    reloading(list, changed);

    expect(readAgain(list)).toBe(false);
  });

  it('has once the reread is answered', () => {
    const list = opened();

    answer(list, reloading(list, changed), loaded([newest], 'end'));

    expect(readAgain(list)).toBe(true);
  });

  it('has once the reread has failed', () => {
    const list = opened();

    answer(list, reloading(list, changed), failed);

    expect(readAgain(list)).toBe(true);
  });

  it('has when a newer page needs no reread', () => {
    const list = opened({ ...served, entries: [] });
    const since = list.state.served;

    rerun(list, changed);

    expect(pagedListReadAgainSince(list.state, since)).toBe(true);
  });
});
