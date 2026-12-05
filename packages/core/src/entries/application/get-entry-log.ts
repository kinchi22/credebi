import { ok, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type Entry } from '../domain/entry';
import { LOG_LIMIT, LOG_PAGE, type EntryLogCursor } from '../domain/entry-log';
import { type EntryRepository } from '../ports/entry-repository';

export type GetEntryLogDependencies = {
  readonly entries: EntryRepository;
};

export type EntryLogEnd = 'more' | 'end' | 'limit';

export type EntryLogPage = {
  readonly entries: readonly Entry[];
  readonly end: EntryLogEnd;
};

export type GetEntryLog = (
  auth: AuthContext,
  input?: { readonly after?: EntryLogCursor; readonly shown?: number },
) => Promise<Result<EntryLogPage, DomainError>>;

export function createGetEntryLog({ entries }: GetEntryLogDependencies): GetEntryLog {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const after = input?.after;
    const shown = input?.shown ?? 0;
    const count = Math.max(0, Math.min(LOG_PAGE, LOG_LIMIT - shown));
    const read = await entries.entryLog(userId.value, {
      ...(after === undefined ? {} : { after }),
      count,
    });
    if (!read.ok) {
      return read;
    }
    const reachedLimit = shown + read.value.entries.length >= LOG_LIMIT;
    const end: EntryLogEnd = !read.value.more ? 'end' : reachedLimit ? 'limit' : 'more';
    return ok({ entries: read.value.entries, end });
  };
}
