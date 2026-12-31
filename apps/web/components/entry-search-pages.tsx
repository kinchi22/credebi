'use client';

import {
  type AccountId,
  type PagedListEnd,
  type LoggedEntry,
  type SearchCriteriaInput,
  type SearchCursorInput,
} from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { SEARCH_RESULT_LIMIT } from '@repo/core/entries';
import { useCallback, useId, type ReactNode } from 'react';
import { type EditEntriesAction } from './edit-selected-entries';
import { type EntryControls } from './entry-list';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { PagedList, type PagedLoad } from './paged-list';
import { MUTED_TEXT, RESULTS_FRAME } from './text-classes';
import { SelectableEntryList } from './selectable-entry-list';
import { accountSearchPath } from '../server/return-path';

type ResultsRegionProps = {
  readonly matchCount: number | undefined;
  readonly children: ReactNode;
};

function ResultsRegion({ matchCount, children }: ResultsRegionProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={RESULTS_FRAME}>
      <div className="flex items-baseline gap-2">
        <h2 id={titleId} className={`${typeClasses.label} text-text-muted`}>
          {t('entrySearch.results')}
        </h2>
        {matchCount === undefined ? null : (
          <span className={MUTED_TEXT}>
            {t('entrySearch.matchCount', { count: matchCount })}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

export type SearchPageLoad = PagedLoad<LoggedEntry>;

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
  readonly entries: readonly LoggedEntry[];
  readonly end: PagedListEnd;
  readonly matchCount?: number | undefined;
  readonly criteria: SearchCriteriaInput;
  readonly controls: EntryControls;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
  readonly editEntries: EditEntriesAction;
  readonly missedRefreshes?: number | undefined;
};

const cursorOf = (entry: LoggedEntry): SearchCursorInput => ({
  entryDate: entry.entryDate,
  enteredAt: entry.enteredAt,
  id: entry.id,
});

type DaysShown = { readonly newest: string; readonly oldest: string };

const daysShown = (shown: readonly LoggedEntry[]): DaysShown => ({
  newest: shown[0]?.entryDate ?? '',
  oldest: shown.at(-1)?.entryDate ?? '',
});

export function EntrySearchPages({
  entries,
  end,
  matchCount,
  criteria,
  controls,
  paging,
  deleteEntries,
  editEntries,
  missedRefreshes,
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
  const accountHref = (account: AccountId): string => accountSearchPath(account, criteria);
  return (
    <PagedList
      entries={entries}
      end={end}
      matchCount={matchCount}
      missedRefreshes={missedRefreshes}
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
      render={(shown, footer, shownMatchCount) => (
        <ResultsRegion matchCount={shownMatchCount}>
          <SelectableEntryList
            entries={shown}
            controls={controls}
            footer={footer}
            deleteEntries={deleteEntries}
            editEntries={editEntries}
            accountHref={accountHref}
            emptyText={t('entrySearch.nothingMatched')}
          />
        </ResultsRegion>
      )}
    />
  );
}
