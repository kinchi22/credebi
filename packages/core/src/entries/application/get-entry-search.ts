import { ok, type DomainError, type PagedListEnd, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import {
  pagedListEnd,
  pageWindow,
  type PageRequest,
  SEARCH_PAGE,
  SEARCH_RESULT_LIMIT,
  type SearchCursor,
} from '../domain/entry-log';
import { type SearchCriteriaDraft } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';
import { readSearchCriteria } from './search-entries';

export type GetEntrySearchDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
};

export type EntrySearchPage = {
  readonly entries: readonly Entry[];
  readonly end: PagedListEnd;
  readonly matchCount?: number;
};

export type GetEntrySearch = (
  auth: AuthContext,
  criteria: SearchCriteriaDraft,
  window?: PageRequest<SearchCursor>,
) => Promise<Result<EntrySearchPage, DomainError>>;

export function createGetEntrySearch({
  entries,
  accounts,
}: GetEntrySearchDependencies): GetEntrySearch {
  return async (auth, draft, window) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const criteria = await readSearchCriteria(accounts, userId.value, draft);
    if (!criteria.ok) {
      return criteria;
    }
    const { window: page, shown } = pageWindow(window, {
      page: SEARCH_PAGE,
      limit: SEARCH_RESULT_LIMIT,
    });
    const read = await entries.search(userId.value, criteria.value, page);
    if (!read.ok) {
      return read;
    }
    const end = pagedListEnd({
      more: read.value.more,
      shown: shown + read.value.entries.length,
      limit: SEARCH_RESULT_LIMIT,
    });
    const continuing = !('through' in page) && page.after !== undefined;
    if (continuing) {
      return ok({ entries: read.value.entries, end });
    }
    if (!read.value.more) {
      return ok({ entries: read.value.entries, end, matchCount: read.value.entries.length });
    }
    const matchCount = await entries.countMatches(userId.value, criteria.value);
    if (!matchCount.ok) {
      return matchCount;
    }
    return ok({ entries: read.value.entries, end, matchCount: matchCount.value });
  };
}
