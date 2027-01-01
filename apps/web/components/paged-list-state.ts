import { type PagedListEnd } from '@repo/contracts';

export type PagedLoad<Item> =
  | {
      readonly outcome: 'loaded';
      readonly entries: readonly Item[];
      readonly end: PagedListEnd;
      readonly matchCount?: number;
    }
  | { readonly outcome: 'failed' };

export type ServedPage<Item> = {
  readonly entries: readonly Item[];
  readonly end: PagedListEnd;
  readonly matchCount?: number | undefined;
  readonly missedRefreshes: number;
};

type Phase = 'idle' | 'loading' | 'failed' | 'rereading' | 'rereadFailed';

export type PagedListState<Item> = {
  readonly mounted: ServedPage<Item>;
  readonly served: ServedPage<Item>;
  readonly shown: readonly Item[];
  readonly end: PagedListEnd;
  readonly matchCount: number | undefined;
  readonly phase: Phase;
  readonly announcement: 'none' | 'loaded' | 'limit';
  readonly missedWhileEmpty: boolean;
};

export type PagedRead<Item> = {
  readonly served: ServedPage<Item>;
  readonly matchCount?: number | undefined;
} & (
  | { readonly kind: 'reread'; readonly through: Item }
  | { readonly kind: 'first-page'; readonly after: Item; readonly shown: readonly Item[] }
  | { readonly kind: 'load-more'; readonly after: Item; readonly shown: readonly Item[] }
);

export type PagedEvent<Item> =
  | { readonly kind: 'rerun'; readonly served: ServedPage<Item> }
  | { readonly kind: 'activate' }
  | { readonly kind: 'in-view' }
  | { readonly kind: 'answered'; readonly read: PagedRead<Item>; readonly answer: PagedLoad<Item> };

export type PagedStep<Item> = {
  readonly state: PagedListState<Item>;
  readonly read?: PagedRead<Item>;
};

export type PagedListView = {
  readonly control: { readonly label: 'loading' | 'retry' | 'show-more'; readonly disabled: boolean } | undefined;
  readonly limitMessage: boolean;
  readonly status: 'loading' | 'failed' | 'limit' | 'loaded' | 'none';
  readonly loadsInView: boolean;
};

export function openPagedList<Item>(served: ServedPage<Item>): PagedListState<Item> {
  return {
    mounted: served,
    served,
    shown: served.entries,
    end: served.end,
    matchCount: served.matchCount,
    phase: 'idle',
    announcement: 'none',
    missedWhileEmpty: false,
  };
}

function reopened<Item>(state: PagedListState<Item>, served: ServedPage<Item>): PagedListState<Item> {
  return { ...openPagedList(served), mounted: state.mounted };
}

export function pagedListAsServed<Item>(state: PagedListState<Item>, served: ServedPage<Item>): PagedListState<Item> {
  return state.missedWhileEmpty && served.missedRefreshes === 0 ? reopened(state, served) : state;
}

const isBusy = (phase: Phase): boolean => phase === 'loading' || phase === 'rereading';

export function pagedListReadAgainSince<Item>(state: PagedListState<Item>, since: ServedPage<Item>): boolean {
  return state.served !== since && state.phase !== 'rereading';
}

function countAfter(
  earlier: number | undefined,
  end: PagedListEnd,
  answered: number | undefined,
  shown: number,
): number | undefined {
  if (earlier === undefined) {
    return undefined;
  }
  if (end === 'end') {
    return shown;
  }
  return answered ?? earlier;
}

const loadsInView = <Item>({ phase, end }: PagedListState<Item>): boolean => phase === 'idle' && end === 'more';

function reload<Item>(state: PagedListState<Item>): PagedStep<Item> {
  const through = state.shown.at(-1);
  if (through === undefined) {
    return { state: { ...state, phase: 'idle', announcement: 'none' } };
  }
  return {
    state: { ...state, phase: 'rereading', announcement: 'none' },
    read: { kind: 'reread', through, served: state.served },
  };
}

function afterRerun<Item>(state: PagedListState<Item>, served: ServedPage<Item>): PagedStep<Item> {
  const arrived =
    served.entries !== state.served.entries || served.missedRefreshes !== state.served.missedRefreshes;
  if (!arrived) {
    return state.served === state.mounted ? { state } : reload(state);
  }
  if (state.shown.length === 0 && served.missedRefreshes === 0) {
    return { state: reopened(state, served) };
  }
  const missedNow = state.shown.length === 0 && served.missedRefreshes > state.served.missedRefreshes;
  return reload({ ...state, served, missedWhileEmpty: state.missedWhileEmpty || missedNow });
}

function loadMore<Item>(state: PagedListState<Item>): PagedStep<Item> {
  const after = state.shown.at(-1);
  if (after === undefined || isBusy(state.phase)) {
    return { state };
  }
  return {
    state: { ...state, phase: 'loading', announcement: 'none' },
    read: { kind: 'load-more', after, shown: state.shown, served: state.served },
  };
}

function announcementAfterReread<Item>(
  state: PagedListState<Item>,
  kind: 'reread' | 'first-page',
  { entries, end }: Extract<PagedLoad<Item>, { readonly outcome: 'loaded' }>,
): PagedListState<Item>['announcement'] {
  if (end === 'limit') {
    return state.end === 'limit' ? state.announcement : 'limit';
  }
  if (kind === 'first-page' && entries.length > 0) {
    return 'loaded';
  }
  return state.announcement === 'limit' ? 'none' : state.announcement;
}

function afterAnswer<Item extends { readonly id: string }>(
  state: PagedListState<Item>,
  read: PagedRead<Item>,
  answer: PagedLoad<Item>,
): PagedStep<Item> {
  if (read.served !== state.served) {
    return { state };
  }
  if (answer.outcome === 'failed') {
    return { state: { ...state, phase: read.kind === 'load-more' ? 'failed' : 'rereadFailed' } };
  }
  if (read.kind === 'load-more') {
    const ids = new Set(read.shown.map((entry) => entry.id));
    const shown = [...read.shown, ...answer.entries.filter((entry) => !ids.has(entry.id))];
    return {
      state: {
        ...state,
        shown,
        end: answer.end,
        matchCount: countAfter(state.matchCount, answer.end, undefined, shown.length),
        phase: 'idle',
        announcement: answer.end === 'limit' ? 'limit' : 'loaded',
      },
    };
  }
  if (read.kind === 'reread' && answer.entries.length === 0 && answer.end === 'more') {
    return {
      state,
      read: { kind: 'first-page', after: read.through, shown: [], matchCount: answer.matchCount, served: read.served },
    };
  }
  const answered = answer.matchCount ?? read.matchCount;
  return {
    state: {
      ...state,
      shown: answer.entries,
      end: answer.end,
      matchCount: countAfter(state.matchCount, answer.end, answered, answer.entries.length),
      phase: 'idle',
      announcement: announcementAfterReread(state, read.kind, answer),
    },
  };
}

export function pagedListAfter<Item extends { readonly id: string }>(
  state: PagedListState<Item>,
  event: PagedEvent<Item>,
): PagedStep<Item> {
  switch (event.kind) {
    case 'rerun':
      return afterRerun(state, event.served);
    case 'activate':
      return state.phase === 'rereadFailed' ? reload(state) : loadMore(state);
    case 'in-view':
      return loadsInView(state) ? loadMore(state) : { state };
    case 'answered':
      return afterAnswer(state, event.read, event.answer);
  }
}

export function pagedListView<Item>(state: PagedListState<Item>): PagedListView {
  const { phase, end, announcement } = state;
  const busy = isBusy(phase);
  const failed = phase === 'failed' || phase === 'rereadFailed';
  const settledLabel = failed ? 'retry' : 'show-more';
  const settledStatus = failed ? 'failed' : announcement;
  return {
    control:
      end === 'more' || phase === 'rereadFailed'
        ? { label: busy ? 'loading' : settledLabel, disabled: busy }
        : undefined,
    limitMessage: end === 'limit',
    status: busy ? 'loading' : settledStatus,
    loadsInView: loadsInView(state),
  };
}
