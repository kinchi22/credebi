import { useTranslations } from 'next-intl';
import { type PagedListEnd, type LoggedEntry, type SearchCriteriaInput } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, type ReactNode } from 'react';
import { type EntrySearchAnswer } from '../server/entry-search';
import { EntryRowsSkeleton } from './entries-skeletons';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { EntrySearchPages, type SearchPaging } from './entry-search-pages';
import { SkeletonLine, SkeletonSection } from './skeleton';
import { DANGER_TEXT, MUTED_TEXT } from './text-classes';

export const RESULTS_FRAME = 'flex flex-col gap-2';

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
        <h2
          id={titleId}
          className={`${typeClasses.label} text-text-muted`}
        >
          {t('entrySearch.results')}
        </h2>
        {matchCount === undefined ? null : (
          <span className={`${typeClasses['body-sm']} text-text-muted`}>
            {t('entrySearch.matchCount', { count: matchCount })}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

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
  return (
    <ResultsRegion matchCount={matchCount}>
      {entries.length === 0 ? (
        <p className={MUTED_TEXT}>{t('entrySearch.nothingMatched')}</p>
      ) : (
        <EntrySearchPages
          entries={entries}
          end={end}
          criteria={criteria}
          controls={controls}
          paging={paging}
          deleteEntries={deleteEntries}
        />
      )}
    </ResultsRegion>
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
