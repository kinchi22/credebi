'use server';

import {
  ACCOUNT_TREND_CHART,
  entryLogShownSchema,
  searchCriteriaSchema,
  searchCursorSchema,
  type SearchPageInput,
} from '@repo/contracts';
import { refresh } from 'next/cache';
import { answerOpenedAccountTrend, type AccountTrendAnswer } from '../../../../../server/account-trend';
import { keepChartView } from '../../../../../server/chart-view';
import { type SearchPageLoad } from '../../../../../components/entry-search-pages';
import { createContext } from '../../../../../server/context';
import { answerDefaultRangeSearch, type EntrySearchAnswer } from '../../../../../server/entry-search';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

export async function searchDefaultRange(range: unknown): Promise<EntrySearchAnswer> {
  const caller = createCaller(await createContext());
  return withSectionFault('entry-search.results', () =>
    answerDefaultRangeSearch(
      (criteria) => orSignIn(caller.entries.search(criteria), ENTRY_SEARCH_PATH),
      range,
    ),
  );
}

export async function readAccountTrend(criteria: unknown): Promise<AccountTrendAnswer> {
  const caller = createCaller(await createContext());
  return withSectionFault('entry-search.account-trend', () =>
    answerOpenedAccountTrend(
      (asked) => orSignIn(caller.entries.accountTrend(asked), pathWithQuery(ENTRY_SEARCH_PATH, asked)),
      criteria,
    ),
  );
}

export async function keepShownAccountTrend(shownSeriesIds: unknown): Promise<boolean> {
  const context = await createContext();
  const caller = createCaller(context);
  const kept = await keepChartView(
    (input) => caller.charts.changeView(input),
    context.container.logger,
    ACCOUNT_TREND_CHART,
    shownSeriesIds,
  );
  if (kept) {
    refresh();
  }
  return kept;
}

async function readSearchPage(input: SearchPageInput): Promise<SearchPageLoad> {
  try {
    const page = await createCaller(await createContext()).entries.search(input);
    return {
      outcome: 'loaded',
      entries: page.entries,
      end: page.end,
      ...(page.matchCount === undefined ? {} : { matchCount: page.matchCount }),
    };
  } catch {
    return { outcome: 'failed' };
  }
}

export async function loadSearchPage(
  criteria: unknown,
  after: unknown,
  shown: unknown,
): Promise<SearchPageLoad> {
  const parsedCriteria = searchCriteriaSchema.safeParse(criteria);
  const cursor = searchCursorSchema.safeParse(after);
  const count = entryLogShownSchema.safeParse(shown);
  if (!parsedCriteria.success || !cursor.success || !count.success) {
    return { outcome: 'failed' };
  }
  return readSearchPage({ ...parsedCriteria.data, window: { after: cursor.data, shown: count.data } });
}

export async function rereadSearchPage(criteria: unknown, through: unknown): Promise<SearchPageLoad> {
  const parsedCriteria = searchCriteriaSchema.safeParse(criteria);
  const cursor = searchCursorSchema.safeParse(through);
  if (!parsedCriteria.success || !cursor.success) {
    return { outcome: 'failed' };
  }
  return readSearchPage({ ...parsedCriteria.data, window: { through: cursor.data } });
}
