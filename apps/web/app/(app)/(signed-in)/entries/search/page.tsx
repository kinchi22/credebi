import { parseSearchQuery, type SearchQuery } from '@repo/contracts';
import { randomUUID } from 'node:crypto';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { AccountTrendMark } from '../../../../../components/account-trend-panel';
import { AccountTrendSlot } from '../../../../../components/account-trend-section';
import { EntrySearchFormSkeleton } from '../../../../../components/entry-search-form-skeleton';
import { EntrySearchSkeleton } from '../../../../../components/entry-search-results';
import {
  EntrySearchColdVisitSection,
  EntrySearchFormSection,
  EntrySearchSection,
} from '../../../../../components/entry-search-section';
import { LoadingSection } from '../../../../../components/loading-section';
import { SectionErrorBoundary } from '../../../../../components/section-error-boundary';
import { PAGE_HEADING } from '../../../../../components/text-classes';
import { createContext } from '../../../../../server/context';
import { parsedOrEmpty } from '../../../../../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery, signInPath } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { addEntryTemplate, deleteEntries, deleteEntry, editEntries, editEntry } from '../actions';
import {
  keepShownAccountTrend,
  loadSearchPage,
  readAccountTrend,
  rereadSearchPage,
  searchDefaultRange,
} from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('entrySearch.title') };
}

type EntrySearchPageProps = {
  readonly searchParams: Promise<SearchQuery>;
};

export default async function EntrySearchPage({
  searchParams,
}: EntrySearchPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const t = await getTranslations();
  const heading = <h1 className={PAGE_HEADING}>{t('entrySearchPage.heading')}</h1>;
  const controls = { editEntry, deleteEntry, addEntryTemplate };
  const paging = { loadMore: loadSearchPage, reread: rereadSearchPage };
  const formAndResultsSkeletons = (
    <>
      <EntrySearchFormSkeleton />
      <EntrySearchSkeleton />
    </>
  );

  if (pathWithQuery(ENTRY_SEARCH_PATH, query) === ENTRY_SEARCH_PATH) {
    if (!(await createCaller(await createContext()).auth.signedIn())) {
      redirect(signInPath(ENTRY_SEARCH_PATH));
    }
    return (
      <>
        {heading}
        <LoadingSection name={t('entrySearch.title')} skeleton={formAndResultsSkeletons}>
          <EntrySearchColdVisitSection search={searchDefaultRange} controls={controls} paging={paging} deleteEntries={deleteEntries} editEntries={editEntries} />
        </LoadingSection>
      </>
    );
  }

  const renderId = randomUUID();

  return (
    <>
      {heading}
      <AccountTrendMark renderId={renderId} />
      <Suspense key={JSON.stringify(query)} fallback={formAndResultsSkeletons}>
        <SectionErrorBoundary name={t('entrySearch.title')}>
          <EntrySearchFormSection query={query} />
        </SectionErrorBoundary>
        {parsedOrEmpty(parseSearchQuery(query)).account === undefined ? null : (
          <AccountTrendSlot
            key={`trend ${JSON.stringify(query)}`}
            query={query}
            renderId={renderId}
            keep={keepShownAccountTrend}
            read={readAccountTrend}
          />
        )}
        <LoadingSection
          key={JSON.stringify(query)}
          name={t('entrySearch.results')}
          skeleton={<EntrySearchSkeleton />}
        >
          <EntrySearchSection query={query} controls={controls} paging={paging} deleteEntries={deleteEntries} editEntries={editEntries} />
        </LoadingSection>
      </Suspense>
    </>
  );
}
