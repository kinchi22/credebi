import {
  accountsIn,
  parseSearchQuery,
  searchCriteriaSchema,
  type AccountTrendOutput,
  type ChartOutput,
  type DrawnAccountTrendOutput,
  type SearchCriteriaInput,
  type SearchQuery,
} from '@repo/contracts';
import { matchedTrend, type TrendKind } from '@repo/core/entries';
import { type EntrySearchAnswer } from './entry-search';
import { shownOrThrow, unanswered, type Shown } from './report-outcome';

export type ShowAccountTrend = (criteria: SearchCriteriaInput) => Promise<AccountTrendOutput>;

export type AccountTrendAnswer =
  | { readonly outcome: 'answered'; readonly trend: DrawnAccountTrendOutput }
  | { readonly outcome: 'none' }
  | { readonly outcome: 'tooLarge'; readonly kind: TrendKind }
  | { readonly outcome: 'rangeTooLong'; readonly kind: TrendKind }
  | { readonly outcome: 'unavailable' };

const NONE = { outcome: 'none' } as const;

async function answerFor(read: ShowAccountTrend, criteria: SearchCriteriaInput): Promise<AccountTrendAnswer> {
  if (criteria.account === undefined) {
    return NONE;
  }

  try {
    const trend = await read(criteria);
    if (trend === null) {
      return NONE;
    }
    if ('days' in trend) {
      return { outcome: 'answered', trend };
    }
    const { undrawn, ...kind } = trend;
    return { outcome: undrawn === 'rangeTooLong' ? 'rangeTooLong' : 'tooLarge', kind };
  } catch (thrown) {
    return unanswered(thrown) === 'refused' ? NONE : { outcome: 'unavailable' };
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

export function collapsedTrendKind(
  chart: ChartOutput,
  results: EntrySearchAnswer,
  query: SearchQuery,
): TrendKind | undefined {
  const parsed = parseSearchQuery(query);
  if (!parsed.ok || results.outcome !== 'answered') {
    return undefined;
  }
  const account = accountsIn(chart).find(({ id }) => id === parsed.value.account);
  const matched = results.entries.map(({ entryDate }) => entryDate);
  return account && matchedTrend(account.accountType, parsed.value, matched)?.kind;
}

export async function shownAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<Shown<AccountTrendAnswer>> {
  return shownOrThrow(await answerAccountTrend(read, query), 'The account trend could not be loaded.');
}
