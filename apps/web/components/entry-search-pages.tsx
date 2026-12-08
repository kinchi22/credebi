'use client';

import {
  type PagedListEnd,
  type PostedEntry,
  type SearchCriteriaInput,
  type SearchCursorInput,
} from '@repo/contracts';
import { useCallback, type ReactNode } from 'react';
import { type EntryControls } from './entry-list';
import { LinkedEntryList } from './linked-entry-list';
import { PagedList, type PagedLoad } from './paged-list';

export type SearchPageLoad = PagedLoad<PostedEntry>;

export type LoadSearchPageAction = (
  criteria: SearchCriteriaInput,
  after: SearchCursorInput,
  shown: number,
) => Promise<SearchPageLoad>;

export type RereadSearchPageAction = (
  criteria: SearchCriteriaInput,
  through: SearchCursorInput,
) => Promise<SearchPageLoad>;

export type SearchPaging = {
  readonly loadMore: LoadSearchPageAction;
  readonly reread: RereadSearchPageAction;
};

export type EntrySearchPagesProps = {
  readonly entries: readonly PostedEntry[];
  readonly end: PagedListEnd;
  readonly criteria: SearchCriteriaInput;
  readonly controls: EntryControls;
  readonly paging: SearchPaging;
};

const cursorOf = (entry: PostedEntry): SearchCursorInput => ({
  entryDate: entry.entryDate,
  createdAt: entry.createdAt,
  id: entry.id,
});

const noMessage = (): null => null;

const noAnnouncement = (): string => '';

export function EntrySearchPages({
  entries,
  end,
  criteria,
  controls,
  paging,
}: EntrySearchPagesProps): ReactNode {
  const { loadMore, reread } = paging;
  const loadNext = useCallback(
    (after: SearchCursorInput, shown: number) => loadMore(criteria, after, shown),
    [loadMore, criteria],
  );
  const rereadThrough = useCallback(
    (through: SearchCursorInput) => reread(criteria, through),
    [reread, criteria],
  );
  return (
    <PagedList
      entries={entries}
      end={end}
      cursorOf={cursorOf}
      loadMore={loadNext}
      reread={rereadThrough}
      limitAnnouncement={noAnnouncement}
      endMessage={noMessage}
      render={(shown, footer) => <LinkedEntryList entries={shown} controls={controls} footer={footer} />}
    />
  );
}
