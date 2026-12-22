import {
  type ConnectionId,
  type DomainError,
  ok,
  type EntryId,
  type Result,
  type UserId,
} from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { changesEntry } from '../domain/correction';
import { makePostedEntry, type Entry, type EntryDraft } from '../domain/entry';
import { retriedEntry } from '../domain/request-key';
import { type EntryRepository } from '../ports/entry-repository';
import { type UnitOfWork } from '../ports/unit-of-work';

export type PostEntryDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
  readonly unitOfWork: UnitOfWork;
  readonly newEntryId: () => EntryId;
  readonly now: () => Date;
};

export type PostAnswer = {
  readonly outcome: 'posted' | 'repeated';
  readonly entry: Entry;
};

export type PostOptions =
  | { readonly requestKey?: string | undefined; readonly unlessRepeated?: never }
  | { readonly requestKey?: never; readonly unlessRepeated: boolean };

export type PostEntry = (
  auth: AuthContext,
  draft: EntryDraft,
  options?: PostOptions,
) => Promise<Result<PostAnswer, DomainError>>;

const answeredAsPosted = (entry: Result<Entry, DomainError>): Result<PostAnswer, DomainError> =>
  entry.ok ? ok({ outcome: 'posted', entry: entry.value }) : entry;

export function createPostEntry({
  entries,
  accounts,
  unitOfWork,
  newEntryId,
  now,
}: PostEntryDependencies): PostEntry {
  const madeEntry = async (userId: UserId, draft: EntryDraft): Promise<Result<Entry, DomainError>> => {
    const chart = await accounts.readChart(userId);
    if (!chart.ok) {
      return chart;
    }
    const stamped = now();
    return makePostedEntry(
      draft,
      { id: newEntryId(), createdAt: stamped, enteredAt: stamped },
      chart.value.accounts,
    );
  };

  const postedOnce = (
    connectionId: ConnectionId | undefined,
    userId: UserId,
    draft: EntryDraft,
    requestKey: string,
  ): Promise<Result<Entry, DomainError>> =>
    unitOfWork.run(async (transactional, requestKeys) => {
      const recorded = await requestKeys.find(userId, requestKey);
      if (!recorded.ok) {
        return recorded;
      }
      if (recorded.value !== undefined) {
        const found = await transactional.find(userId, recorded.value);
        return found.ok ? retriedEntry(requestKey, draft, found.value) : found;
      }

      const entry = await madeEntry(userId, draft);
      if (!entry.ok) {
        return entry;
      }
      const saved = await transactional.save(userId, entry.value);
      if (!saved.ok) {
        return saved;
      }
      const recording = await requestKeys.record(userId, {
        requestKey,
        entryId: entry.value.id,
        connectionId,
      });
      return recording.ok ? entry : recording;
    });

  const latestAlike = async (
    userId: UserId,
    draft: EntryDraft,
  ): Promise<Result<Entry | undefined, DomainError>> => {
    const read = await entries.entryLog(userId, { count: 1 });
    if (!read.ok) {
      return read;
    }
    const [latest] = read.value.entries;
    return ok(latest === undefined || changesEntry(draft, latest) ? undefined : latest);
  };

  return async (auth, draft, options) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const requestKey = options?.requestKey;
    if (requestKey !== undefined) {
      const first = await postedOnce(auth.connectionId, userId.value, draft, requestKey);
      return answeredAsPosted(
        first.ok || first.error.code !== 'CONFLICT'
          ? first
          : await postedOnce(auth.connectionId, userId.value, draft, requestKey),
      );
    }

    const entry = await madeEntry(userId.value, draft);
    if (!entry.ok) {
      return entry;
    }
    if (options?.unlessRepeated === true) {
      const alike = await latestAlike(userId.value, draft);
      if (!alike.ok) {
        return alike;
      }
      if (alike.value !== undefined) {
        return ok({ outcome: 'repeated', entry: alike.value });
      }
    }
    const saved = await entries.save(userId.value, entry.value);
    return saved.ok ? answeredAsPosted(entry) : saved;
  };
}
