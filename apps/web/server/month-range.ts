import {
  monthRangeQuerySchema,
  parseMonthRangeQuery,
  type MonthRangeQuery,
  type SearchQuery,
} from '@repo/contracts';
import { parsedOrEmpty, unanswered, type Unanswered } from './report-outcome';

export type ShownRange = Partial<MonthRangeQuery>;

export type MonthRangeAnswer<Shown> =
  | { readonly outcome: 'answered'; readonly range: MonthRangeQuery; readonly shown: Shown }
  | { readonly outcome: Unanswered; readonly range: ShownRange };

export function rangeOfQuery(query: SearchQuery): ShownRange {
  return parsedOrEmpty(parseMonthRangeQuery(query));
}

export async function answerMonthRange<Shown>(
  show: (range: MonthRangeQuery) => Promise<Shown>,
  query: SearchQuery,
): Promise<MonthRangeAnswer<Shown>> {
  const range = parseMonthRangeQuery(query);
  if (!range.ok) {
    return { outcome: 'refused', range: {} };
  }

  try {
    return { outcome: 'answered', range: range.value, shown: await show(range.value) };
  } catch (thrown) {
    return { outcome: unanswered(thrown), range: range.value };
  }
}

export async function answerDefaultMonthRange<Shown>(
  show: (range: MonthRangeQuery) => Promise<Shown>,
  range: unknown,
): Promise<MonthRangeAnswer<Shown>> {
  const parsed = monthRangeQuerySchema.safeParse(range);
  if (!parsed.success) {
    return { outcome: 'refused', range: {} };
  }
  return answerMonthRange(show, parsed.data);
}

export type ChartedAnswer<Output> = {
  readonly answer: MonthRangeAnswer<Output>;
  readonly shownSeriesIds: readonly string[];
};
