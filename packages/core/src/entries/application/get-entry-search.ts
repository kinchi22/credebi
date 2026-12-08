import { ok, type DomainError, type PagedListEnd, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import {
  pagedListEnd,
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
};

export type GetEntrySearch = (
  auth: AuthContext,
  criteria: SearchCriteriaDraft,
  window?:
    | { readonly after?: SearchCursor; readonly shown?: number }
    | { readonly through: SearchCursor },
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
    const shown = window !== undefined && 'shown' in window ? (window.shown ?? 0) : 0;
    const read =
      window !== undefined && 'through' in window
        ? await entries.search(userId.value, criteria.value, {
            through: window.through,
            count: SEARCH_RESULT_LIMIT,
          })
        : await entries.search(userId.value, criteria.value, {
            ...(window?.after === undefined ? {} : { after: window.after }),
            count: Math.max(0, Math.min(SEARCH_PAGE, SEARCH_RESULT_LIMIT - shown)),
          });
    if (!read.ok) {
      return read;
    }
    const end = pagedListEnd({
      more: read.value.more,
      shown: shown + read.value.entries.length,
      limit: SEARCH_RESULT_LIMIT,
    });
    return ok({ entries: read.value.entries, end });
  };
}
