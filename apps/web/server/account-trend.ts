import {
  accountsIn,
  parseSearchQuery,
  searchCriteriaSchema,
  type AccountTrendOutput,
  type ChartOutput,
  type SearchCriteriaInput,
  type SearchQuery,
} from '@repo/contracts';
import { isTrended, trendRange } from '@repo/core/entries';
import { type EntrySearchAnswer } from './entry-search';
import { shownOrThrow, unanswered, type Shown } from './report-outcome';

export type ShowAccountTrend = (criteria: SearchCriteriaInput) => Promise<AccountTrendOutput>;

export type AccountTrendAnswer =
  | { readonly outcome: 'answered'; readonly trend: NonNullable<AccountTrendOutput> }
  | { readonly outcome: 'none' }
  | { readonly outcome: 'tooLarge' }
  | { readonly outcome: 'unavailable' };

const NONE = { outcome: 'none' } as const;

async function answerFor(read: ShowAccountTrend, criteria: SearchCriteriaInput): Promise<AccountTrendAnswer> {
  if (criteria.account === undefined) {
    return NONE;
  }

  try {
    const trend = await read(criteria);
    return trend === null ? NONE : { outcome: 'answered', trend };
  } catch (thrown) {
    const outcome = unanswered(thrown);
    return outcome === 'refused' ? NONE : { outcome };
  }
}

export async function answerAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<AccountTrendAnswer> {
  const parsed = parseSearchQuery(query);
  return parsed.ok ? answerFor(read, parsed.value) : NONE;
}

export async function answerOpenedAccountTrend(read: ShowAccountTrend, criteria: unknown): Promise<AccountTrendAnswer> {
  const parsed = searchCriteriaSchema.safeParse(criteria);
  return parsed.success ? answerFor(read, parsed.data) : NONE;
}

export function hasCollapsedTrend(chart: ChartOutput, results: EntrySearchAnswer, query: SearchQuery): boolean {
  const parsed = parseSearchQuery(query);
  if (!parsed.ok || results.outcome !== 'answered' || results.entries.length === 0) {
    return false;
  }
  const account = accountsIn(chart).find(({ id }) => id === parsed.value.account);
  return account !== undefined && isTrended(account.accountType) && trendRange(parsed.value) !== undefined;
}

export async function shownAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<Shown<AccountTrendAnswer>> {
  return shownOrThrow(await answerAccountTrend(read, query), 'The account trend could not be loaded.');
}
