'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type EntrySearchAnswer } from '../server/entry-search';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { EntrySearchForm, type EntrySearchFormProps } from './entry-search-form';
import { type SearchPaging } from './entry-search-pages';
import { EntrySearchOutcome } from './entry-search-results';
import { type SectionRead } from '../server/section-read';
import { KeptRead } from './kept-read';

export type KeptEntrySearchProps = {
  readonly read: SectionRead<{ readonly answer: EntrySearchAnswer; readonly controls: EntryControls }>;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
};

export function KeptEntrySearch({ read, paging, deleteEntries }: KeptEntrySearchProps): ReactNode {
  const t = useTranslations();
  return (
    <KeptRead read={read} name={t('entrySearch.results')}>
      {({ answer, controls }, missedRefreshes) => (
        <EntrySearchOutcome
          answer={answer}
          controls={controls}
          paging={paging}
          deleteEntries={deleteEntries}
          missedRefreshes={missedRefreshes}
        />
      )}
    </KeptRead>
  );
}

export function KeptEntrySearchForm({ read }: { readonly read: SectionRead<EntrySearchFormProps> }): ReactNode {
  const t = useTranslations();
  return (
    <KeptRead read={read} name={t('entrySearch.title')}>
      {(form) => <EntrySearchForm {...form} />}
    </KeptRead>
  );
}
