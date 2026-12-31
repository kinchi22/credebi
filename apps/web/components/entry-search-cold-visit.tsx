'use client';

import { defaultSearchRange, type DayRange } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { type EditEntriesAction } from './edit-selected-entries';
import { type EntrySearchAnswer } from '../server/entry-search';
import { type DeleteEntryAction } from './delete-entry';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EditEntryAction } from './edit-entry';
import { type EntryControls } from './entry-list';
import { EntrySearchForm } from './entry-search-form';
import { type SearchPaging } from './entry-search-pages';
import { EntrySearchOutcome, EntrySearchSkeleton } from './entry-search-results';
import { type SectionRead } from '../server/section-read';
import { KeptRead } from './kept-read';
import { RetryingColdVisit } from './retrying-cold-visit';
import { SectionFailure } from './section-error-boundary';
import { UNAVAILABLE, useDefaultAnswer } from './use-default-answer';

export type SearchDefaultRange = (range: DayRange) => Promise<EntrySearchAnswer>;

export type EntrySearchColdVisitProps = {
  readonly search: SearchDefaultRange;
  readonly read: SectionRead<EntryControls>;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
  readonly editEntries: EditEntriesAction;
};

function searchingAgainAfter<Args extends readonly unknown[], Result extends { readonly outcome: string }>(
  action: (...args: Args) => Promise<Result>,
  changing: readonly Result['outcome'][],
  searchAgain: () => void,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    const result = await action(...args);
    if (changing.includes(result.outcome)) {
      searchAgain();
    }
    return result;
  };
}

type AttemptProps = Omit<EntrySearchColdVisitProps, 'read'> & {
  readonly controls: EntryControls;
  readonly controlsMissed: number;
  readonly retry: () => void;
};

function ColdVisitAttempt({
  search,
  controls,
  controlsMissed,
  paging,
  deleteEntries,
  editEntries,
  retry,
}: AttemptProps): ReactNode {
  const t = useTranslations();
  const [revision, setRevision] = useState(0);
  const { asked: range, todayKey, answer, missedRefreshes } = useDefaultAnswer(
    defaultSearchRange,
    search,
    revision,
    'keeps',
  );
  const { deleteEntry, editEntry } = controls;
  const searchAgain = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);
  const deleteAndSearchAgain = useMemo<DeleteEntryAction>(
    () => searchingAgainAfter(deleteEntry, ['deleted'], searchAgain),
    [deleteEntry, searchAgain],
  );
  const deleteManyAndSearchAgain = useMemo<DeleteEntriesAction>(
    () => searchingAgainAfter(deleteEntries, ['deleted'], searchAgain),
    [deleteEntries, searchAgain],
  );
  const editManyAndSearchAgain = useMemo<EditEntriesAction>(
    () => searchingAgainAfter(editEntries, ['edited', 'refused'], searchAgain),
    [editEntries, searchAgain],
  );
  const editAndSearchAgain = useMemo<EditEntryAction>(
    () => searchingAgainAfter(editEntry, ['saved'], searchAgain),
    [editEntry, searchAgain],
  );

  let results: ReactNode;
  if (answer === undefined) {
    results = <EntrySearchSkeleton />;
  } else if (answer === UNAVAILABLE) {
    results = <SectionFailure name={t('entrySearch.results')} retry={retry} />;
  } else {
    results = (
      <EntrySearchOutcome
        answer={answer}
        missedRefreshes={missedRefreshes + controlsMissed}
        controls={{ ...controls, deleteEntry: deleteAndSearchAgain, editEntry: editAndSearchAgain }}
        paging={paging}
        deleteEntries={deleteManyAndSearchAgain}
        editEntries={editManyAndSearchAgain}
      />
    );
  }

  return (
    <>
      <EntrySearchForm
        key={todayKey}
        criteria={range ?? {}}
        chart={controls.chart}
        titles={controls.titles}
      />
      {results}
    </>
  );
}

export function EntrySearchColdVisit({ search, read, paging, deleteEntries, editEntries }: EntrySearchColdVisitProps): ReactNode {
  const t = useTranslations();
  return (
    <KeptRead read={read} name={t('entrySearch.title')}>
      {(controls, controlsMissed) => (
        <RetryingColdVisit>
          {(retry) => (
            <ColdVisitAttempt
              search={search}
              controls={controls}
              controlsMissed={controlsMissed}
              paging={paging}
              deleteEntries={deleteEntries}
              editEntries={editEntries}
              retry={retry}
            />
          )}
        </RetryingColdVisit>
      )}
    </KeptRead>
  );
}
