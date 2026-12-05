import { ok, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import { LOG_PAGE, type EntryLogCursor } from '../domain/entry-log';
import { type EntryRepository } from '../ports/entry-repository';

export type GetEntryLogDependencies = {
  readonly entries: EntryRepository;
};

export type EntryLogEnd = 'more' | 'end';

export type EntryLogPage = {
  readonly entries: readonly Entry[];
  readonly end: EntryLogEnd;
};

export type GetEntryLog = (
  auth: AuthContext,
  input?: { readonly after?: EntryLogCursor },
) => Promise<Result<EntryLogPage, DomainError>>;

export function createGetEntryLog({ entries }: GetEntryLogDependencies): GetEntryLog {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const after = input?.after;
    const read = await entries.entryLog(userId.value, {
      ...(after === undefined ? {} : { after }),
      count: LOG_PAGE,
    });
    if (!read.ok) {
      return read;
    }
    return ok({ entries: read.value.entries, end: read.value.more ? 'more' : 'end' });
  };
}
