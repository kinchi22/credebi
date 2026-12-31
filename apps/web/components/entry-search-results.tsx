import { useTranslations } from 'next-intl';
import { type EditEntriesAction } from './edit-selected-entries';
import { type ReactNode } from 'react';
import { type EntrySearchAnswer } from '../server/entry-search';
import { EntryRowsSkeleton } from './entries-skeletons';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { EntrySearchPages, type SearchPaging } from './entry-search-pages';
import { SkeletonLine, SkeletonSection } from './skeleton';
import { DANGER_TEXT, RESULTS_FRAME } from './text-classes';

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
  readonly editEntries: EditEntriesAction;
  readonly missedRefreshes?: number;
};

export function EntrySearchOutcome({ answer, controls, paging, deleteEntries, editEntries, missedRefreshes }: EntrySearchOutcomeProps): ReactNode {
  const t = useTranslations();
  return answer.outcome === 'refused' ? (
    <p role="alert" className={DANGER_TEXT}>
      {t('entrySearch.refused')}
    </p>
  ) : (
    <EntrySearchPages
      entries={answer.entries}
      end={answer.end}
      matchCount={answer.matchCount}
      missedRefreshes={missedRefreshes}
      criteria={answer.criteria}
      controls={controls}
      paging={paging}
      deleteEntries={deleteEntries}
      editEntries={editEntries}
    />
  );
}
