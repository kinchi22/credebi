import { parseSearchQuery, type SearchQuery } from '@repo/contracts';
import { type EditEntriesAction } from './edit-selected-entries';
import { type ReactNode } from 'react';
import { answerEntrySearch } from '../server/entry-search';
import { parsedOrEmpty } from '../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import {
  chartOfRequest,
  readOfRequest,
  settingsOfRequest,
  titlesOfRequest,
} from '../server/signed-in-read-request';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryRowActions } from './entry-list';
import { EntrySearchColdVisit, type SearchDefaultRange } from './entry-search-cold-visit';
import { type SearchPaging } from './entry-search-pages';
import { KeptEntrySearch, KeptEntrySearchForm } from './kept-entry-search';

export async function EntrySearchFormSection({ query }: { readonly query: SearchQuery }): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    const [chart, titles] = await withSectionFault('entry-search.form', () =>
      Promise.all([chartOfRequest(path), titlesOfRequest(path)]),
    );
    return { criteria: parsedOrEmpty(parseSearchQuery(query)), chart, titles };
  });
  return <KeptEntrySearchForm read={read} />;
}

export type EntrySearchSectionProps = {
  readonly query: SearchQuery;
  readonly controls: EntryRowActions;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
  readonly editEntries: EditEntriesAction;
};

export async function EntrySearchSection({ query, controls, paging, deleteEntries, editEntries }: EntrySearchSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    const [settings, chart, titles, answer] = await withSectionFault('entry-search.results', () =>
      Promise.all([
        settingsOfRequest(path),
        chartOfRequest(path),
        titlesOfRequest(path),
        answerEntrySearch((criteria) => readOfRequest(path, (caller) => caller.entries.search(criteria)), query),
      ]),
    );
    return { answer, controls: { ...controls, chart, titles, entryFormMode: settings.entryFormMode } };
  });
  return <KeptEntrySearch read={read} paging={paging} deleteEntries={deleteEntries} editEntries={editEntries} />;
}

export type EntrySearchColdVisitSectionProps = {
  readonly search: SearchDefaultRange;
  readonly controls: EntryRowActions;
  readonly paging: SearchPaging;
  readonly deleteEntries: DeleteEntriesAction;
  readonly editEntries: EditEntriesAction;
};

export async function EntrySearchColdVisitSection({
  search,
  controls,
  paging,
  deleteEntries,
  editEntries,
}: EntrySearchColdVisitSectionProps): Promise<ReactNode> {
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    const [settings, chart, titles] = await withSectionFault('entry-search.cold-visit', () =>
      Promise.all([
        settingsOfRequest(ENTRY_SEARCH_PATH),
        chartOfRequest(ENTRY_SEARCH_PATH),
        titlesOfRequest(ENTRY_SEARCH_PATH),
      ]),
    );
    return { ...controls, chart, titles, entryFormMode: settings.entryFormMode };
  });
  return <EntrySearchColdVisit read={read} search={search} paging={paging} deleteEntries={deleteEntries} editEntries={editEntries} />;
}
