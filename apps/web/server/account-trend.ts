import { parseSearchQuery, type AccountTrendOutput, type SearchCriteriaInput, type SearchQuery } from '@repo/contracts';
import { unanswered } from './report-outcome';

export type ShowAccountTrend = (criteria: SearchCriteriaInput) => Promise<AccountTrendOutput>;

export type AccountTrendAnswer =
  | { readonly outcome: 'answered'; readonly trend: NonNullable<AccountTrendOutput> }
  | { readonly outcome: 'none' }
  | { readonly outcome: 'tooLarge' }
  | { readonly outcome: 'unavailable' };

const NONE = { outcome: 'none' } as const;

export async function answerAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<AccountTrendAnswer> {
  const parsed = parseSearchQuery(query);
  if (!parsed.ok || parsed.value.account === undefined) {
    return NONE;
  }

  try {
    const trend = await read(parsed.value);
    return trend === null ? NONE : { outcome: 'answered', trend };
  } catch (thrown) {
    const outcome = unanswered(thrown);
    return outcome === 'refused' ? NONE : { outcome };
  }
}
