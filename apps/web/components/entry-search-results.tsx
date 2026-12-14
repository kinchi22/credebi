import { useTranslations } from 'next-intl';
import { type PagedListEnd, type PostedEntry, type SearchCriteriaInput } from '@repo/contracts';
import { PANEL } from '@repo/ui';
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

function ResultsRegion({ children }: { readonly children: ReactNode }): ReactNode {
  const t = useTranslations();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={RESULTS_FRAME}>
      <h2
        id={titleId}
        className={`${typeClasses.label} text-text-muted`}
      >
        {t('entrySearch.results')}
      </h2>
      {children}
    </section>
  );
}

export type EntrySearchResultsProps = {
  readonly entries: readonly PostedEntry[];
  readonly end: PagedListEnd;
  readonly criteria: SearchCriteriaInput;
  readonly controls: EntryControls;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
};

export function EntrySearchResults({
  entries,
  end,
  criteria,
  controls,
  paging,
  deleteEntries,
}: EntrySearchResultsProps): ReactNode {
  const t = useTranslations();
  return (
    <ResultsRegion>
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
      <SkeletonLine className="w-16" />
      <div className={PANEL}>
        <EntryRowsSkeleton />
      </div>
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
      criteria={answer.criteria}
      controls={controls}
      paging={paging}
      deleteEntries={deleteEntries}
    />
  );
}
