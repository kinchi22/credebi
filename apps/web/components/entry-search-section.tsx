import { parseSearchQuery, type SearchQuery } from '@repo/contracts';
import { type ReactNode } from 'react';
import { answerEntrySearch } from '../server/entry-search';
import { parsedOrEmpty } from '../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import {
  chartOfRequest,
  readOfRequest,
  settingsOfRequest,
  titlesOfRequest,
} from '../server/signed-in-read-request';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryControls } from './entry-list';
import { EntrySearchColdVisit, type SearchDefaultRange } from './entry-search-cold-visit';
import { EntrySearchForm } from './entry-search-form';
import { type SearchPaging } from './entry-search-pages';
import { EntrySearchOutcome } from './entry-search-results';

type SearchActions = Pick<EntryControls, 'editEntry' | 'deleteEntry'> & {
  readonly deleteEntries: DeleteEntriesAction;
};

export async function EntrySearchFormSection({ query }: { readonly query: SearchQuery }): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const [chart, titles] = await Promise.all([chartOfRequest(path), titlesOfRequest(path)]);
  return <EntrySearchForm criteria={parsedOrEmpty(parseSearchQuery(query))} chart={chart} titles={titles} />;
}

export type EntrySearchSectionProps = {
  readonly query: SearchQuery;
  readonly controls: SearchActions;
  readonly paging: SearchPaging;
};

export async function EntrySearchSection({ query, controls: actions, paging }: EntrySearchSectionProps): Promise<ReactNode> {
  const { deleteEntries, ...controls } = actions;
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const [settings, chart, titles, answer] = await withSectionFault('entry-search.results', () =>
    Promise.all([
      settingsOfRequest(path),
      chartOfRequest(path),
      titlesOfRequest(path),
      answerEntrySearch((criteria) => readOfRequest(path, (caller) => caller.entries.search(criteria)), query),
    ]),
  );
  return (
    <EntrySearchOutcome
      answer={answer}
      controls={{ ...controls, chart, titles, entryFormMode: settings.entryFormMode }}
      paging={paging}
      deleteEntries={deleteEntries}
    />
  );
}

export type EntrySearchColdVisitSectionProps = {
  readonly search: SearchDefaultRange;
  readonly controls: SearchActions;
  readonly paging: SearchPaging;
};

export async function EntrySearchColdVisitSection({
  search,
  controls: actions,
  paging,
}: EntrySearchColdVisitSectionProps): Promise<ReactNode> {
  const { deleteEntries, ...controls } = actions;
  const [settings, chart, titles] = await Promise.all([
    settingsOfRequest(ENTRY_SEARCH_PATH),
    chartOfRequest(ENTRY_SEARCH_PATH),
    titlesOfRequest(ENTRY_SEARCH_PATH),
  ]);
  return (
    <EntrySearchColdVisit
      search={search}
      controls={{ ...controls, chart, titles, entryFormMode: settings.entryFormMode }}
      paging={paging}
      deleteEntries={deleteEntries}
    />
  );
}
