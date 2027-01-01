import {
  parseSearchQuery,
  type AccountTrendOutput,
  type DrawnAccountTrendOutput,
  type SearchCriteriaInput,
  type SearchQuery,
} from '@repo/contracts';
import { shownOrThrow, unanswered, type Shown } from './report-outcome';

export type ShowAccountTrend = (criteria: SearchCriteriaInput) => Promise<AccountTrendOutput>;

export type AccountTrendAnswer =
  | { readonly outcome: 'answered'; readonly trend: DrawnAccountTrendOutput }
  | { readonly outcome: 'none' }
  | { readonly outcome: 'tooLarge'; readonly figure: DrawnAccountTrendOutput['figure'] }
  | { readonly outcome: 'rangeTooLong'; readonly figure: DrawnAccountTrendOutput['figure'] }
  | { readonly outcome: 'unavailable' };

const NONE = { outcome: 'none' } as const;

export async function answerAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<AccountTrendAnswer> {
  const parsed = parseSearchQuery(query);
  if (!parsed.ok || parsed.value.account === undefined) {
    return NONE;
  }

  try {
    const trend = await read(parsed.value);
    if (trend === null) {
      return NONE;
    }
    if ('days' in trend) {
      return { outcome: 'answered', trend };
    }
    return trend.undrawn === 'rangeTooLong'
      ? { outcome: 'rangeTooLong', figure: trend.figure }
      : { outcome: 'tooLarge', figure: trend.figure };
  } catch (thrown) {
    return unanswered(thrown) === 'refused' ? NONE : { outcome: 'unavailable' };
  }
}

export async function shownAccountTrend(read: ShowAccountTrend, query: SearchQuery): Promise<Shown<AccountTrendAnswer>> {
  return shownOrThrow(await answerAccountTrend(read, query), 'The account trend could not be loaded.');
}
