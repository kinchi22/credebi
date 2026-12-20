import { useTranslations } from 'next-intl';
import { type PagedListEnd, type LoggedEntry, type SearchCriteriaInput } from '@repo/contracts';
import { type ReactNode } from 'react';
import { type EntrySearchAnswer } from '../server/entry-search';
import { EntryRowsSkeleton } from './entries-skeletons';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { EntrySearchPages, RESULTS_FRAME, ResultsRegion, type SearchPaging } from './entry-search-pages';
import { SkeletonLine, SkeletonSection } from './skeleton';
import { DANGER_TEXT, MUTED_TEXT } from './text-classes';

export type EntrySearchResultsProps = {
  readonly entries: readonly LoggedEntry[];
  readonly end: PagedListEnd;
  readonly matchCount?: number | undefined;
  readonly criteria: SearchCriteriaInput;
  readonly controls: EntryControls;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
};

export function EntrySearchResults({
  entries,
  end,
  matchCount,
  criteria,
  controls,
  paging,
  deleteEntries,
}: EntrySearchResultsProps): ReactNode {
  const t = useTranslations();
  return entries.length === 0 ? (
    <ResultsRegion matchCount={matchCount}>
      <p className={MUTED_TEXT}>{t('entrySearch.nothingMatched')}</p>
    </ResultsRegion>
  ) : (
    <EntrySearchPages
      entries={entries}
      end={end}
      matchCount={matchCount}
      criteria={criteria}
      controls={controls}
      paging={paging}
      deleteEntries={deleteEntries}
    />
  );
}

export function EntrySearchSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('entrySearch.results') })}
      className={RESULTS_FRAME}
    >
      <div className="flex h-5 items-center">
        <SkeletonLine className="w-16" />
      </div>
      <EntryRowsSkeleton />
    </SkeletonSection>
  );
}

export type EntrySearchOutcomeProps = {
  readonly answer: EntrySearchAnswer;
  readonly controls: EntryControls;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
};

export function EntrySearchOutcome({ answer, controls, paging, deleteEntries }: EntrySearchOutcomeProps): ReactNode {
  const t = useTranslations();
  return answer.outcome === 'refused' ? (
    <p role="alert" className={DANGER_TEXT}>
      {t('entrySearch.refused')}
    </p>
  ) : (
    <EntrySearchResults
      entries={answer.entries}
      end={answer.end}
      matchCount={answer.matchCount}
      criteria={answer.criteria}
      controls={controls}
      paging={paging}
      deleteEntries={deleteEntries}
    />
  );
}
