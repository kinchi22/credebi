import {
  parseSearchQuery,
  searchCriteriaSchema,
  type PagedListEnd,
  type PostedEntry,
  type SearchCriteriaInput,
  type SearchPageOutput,
  type SearchQuery,
} from '@repo/contracts';
import { fromTrpcError } from './domain-error';
import { parsedOrEmpty } from './report-outcome';

export type SearchForEntries = (criteria: SearchCriteriaInput) => Promise<SearchPageOutput>;

export type EntrySearchAnswer =
  | {
      readonly outcome: 'answered';
      readonly criteria: SearchCriteriaInput;
      readonly entries: readonly PostedEntry[];
      readonly end: PagedListEnd;
    }
  | { readonly outcome: 'refused'; readonly criteria: SearchCriteriaInput };

export async function answerEntrySearch(
  search: SearchForEntries,
  query: SearchQuery,
): Promise<EntrySearchAnswer> {
  const parsed = parseSearchQuery(query);
  const criteria = parsedOrEmpty(parsed);

  let page: SearchPageOutput;
  try {
    page = await search(criteria);
  } catch (thrown) {
    if (fromTrpcError(thrown).code === 'INVALID_INPUT') {
      return { outcome: 'refused', criteria };
    }
    throw thrown;
  }

  return parsed.ok ? { outcome: 'answered', criteria, entries: page.entries, end: page.end } : { outcome: 'refused', criteria };
}

const defaultRangeSchema = searchCriteriaSchema.pick({ from: true, to: true }).required();

export async function answerDefaultRangeSearch(
  search: SearchForEntries,
  range: unknown,
): Promise<EntrySearchAnswer> {
  const parsed = defaultRangeSchema.safeParse(range);
  if (!parsed.success) {
    return { outcome: 'refused', criteria: {} };
  }
  return answerEntrySearch(search, parsed.data);
}
