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
  input?:
    | { readonly after?: EntryLogCursor; readonly shown?: number }
    | { readonly through: EntryLogCursor },
) => Promise<Result<EntryLogPage, DomainError>>;

export function createGetEntryLog({ entries }: GetEntryLogDependencies): GetEntryLog {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const shown = input !== undefined && 'shown' in input ? (input.shown ?? 0) : 0;
    const read =
      input !== undefined && 'through' in input
        ? await entries.entryLog(userId.value, { through: input.through, count: LOG_LIMIT })
        : await entries.entryLog(userId.value, {
            ...(input?.after === undefined ? {} : { after: input.after }),
            count: Math.max(0, Math.min(LOG_PAGE, LOG_LIMIT - shown)),
          });
    if (!read.ok) {
      return read;
    }
    const reachedLimit = shown + read.value.entries.length >= LOG_LIMIT;
    const end: EntryLogEnd = !read.value.more ? 'end' : reachedLimit ? 'limit' : 'more';
    return ok({ entries: read.value.entries, end });
  };
}
