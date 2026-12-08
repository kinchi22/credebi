'use client';

import {
  type PagedListEnd,
  type PostedEntry,
  type SearchCriteriaInput,
  type SearchCursorInput,
} from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { SEARCH_RESULT_LIMIT } from '@repo/core/entries';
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

type DaysShown = { readonly newest: string; readonly oldest: string };

const daysShown = (shown: readonly PostedEntry[]): DaysShown => ({
  newest: shown[0]?.entryDate ?? '',
  oldest: shown.at(-1)?.entryDate ?? '',
});

export function EntrySearchPages({
  entries,
  end,
  criteria,
  controls,
  paging,
}: EntrySearchPagesProps): ReactNode {
  const t = useTranslations();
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
      limitAnnouncement={(shown) =>
        t('entrySearch.limitReached', { limit: String(SEARCH_RESULT_LIMIT), ...daysShown(shown) })
      }
      endMessage={(shown) => (
        <p className={`mt-4 ${typeClasses['body-sm']}`}>
          {t('entrySearch.limitMessage', daysShown(shown))}
        </p>
      )}
      render={(shown, footer) => <LinkedEntryList entries={shown} controls={controls} footer={footer} />}
    />
  );
}
