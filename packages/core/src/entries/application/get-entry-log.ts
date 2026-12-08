import { ok, type DomainError, type PagedListEnd, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import { LOG_LIMIT, LOG_PAGE, pagedListEnd, pageWindow, type EntryLogCursor, type PageRequest } from '../domain/entry-log';
import { type EntryRepository } from '../ports/entry-repository';

export type GetEntryLogDependencies = {
  readonly entries: EntryRepository;
};

export type EntryLogPage = {
  readonly entries: readonly Entry[];
  readonly end: PagedListEnd;
};

export type GetEntryLog = (
  auth: AuthContext,
  input?: PageRequest<EntryLogCursor>,
) => Promise<Result<EntryLogPage, DomainError>>;

export function createGetEntryLog({ entries }: GetEntryLogDependencies): GetEntryLog {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const { window, shown } = pageWindow(input, { page: LOG_PAGE, limit: LOG_LIMIT });
    const read = await entries.entryLog(userId.value, window);
    if (!read.ok) {
      return read;
    }
    const end = pagedListEnd({
      more: read.value.more,
      shown: shown + read.value.entries.length,
      limit: LOG_LIMIT,
    });
    return ok({ entries: read.value.entries, end });
  };
}
