import { ok, type DomainError, type Result, type UserId } from '@repo/contracts';
import { readAccountNames } from '../../accounts/application/read-account-names';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import {
  makeSearchCriteria,
  type SearchCriteria,
  type SearchCriteriaDraft,
} from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';

export type SearchEntriesDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
};

export type SearchEntries = (
  auth: AuthContext,
  criteria: SearchCriteriaDraft,
  limit?: number,
) => Promise<Result<readonly Entry[], DomainError>>;

export async function readSearchCriteria(
  accounts: AccountRepository,
  userId: UserId,
  draft: SearchCriteriaDraft,
): Promise<Result<SearchCriteria, DomainError>> {
  const names = await readAccountNames(accounts, userId);
  return names.ok ? makeSearchCriteria(draft, names.value) : names;
}

export function createSearchEntries({
  entries,
  accounts,
}: SearchEntriesDependencies): SearchEntries {
  return async (auth, draft, limit) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const criteria = await readSearchCriteria(accounts, userId.value, draft);
    if (!criteria.ok) {
      return criteria;
    }

    const read = await entries.search(
      userId.value,
      criteria.value,
      limit === undefined ? undefined : { count: limit },
    );
    return read.ok ? ok(read.value.entries) : read;
  };
}
