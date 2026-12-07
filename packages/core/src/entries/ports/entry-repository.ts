import { type DomainError, type EntryId, type Result, type UserId } from '@repo/contracts';
import { type MonthRange, type TrendSums } from '../domain/assets-and-liabilities-trend';
import { type Entry, type FoundEntry } from '../domain/entry';
import { type EntryLogWindow } from '../domain/entry-log';
import { type AccountSums } from '../domain/statement';
import { type TitledEntry } from '../domain/offered-titles';
import { type Reversal } from '../domain/reversal';
import { type SearchCriteria } from '../domain/search-criteria';
import { type OpenDayRange } from '../domain/search-range';

export type { FoundEntry } from '../domain/entry';

export type EntryLogRead = {
  readonly entries: readonly Entry[];
  readonly more: boolean;
};

export type EntryRepository = {
  readonly save: (userId: UserId, entry: Entry) => Promise<Result<void, DomainError>>;
  readonly saveReversal: (
    userId: UserId,
    reversal: Reversal,
  ) => Promise<Result<void, DomainError>>;
  readonly find: (userId: UserId, id: EntryId) => Promise<Result<FoundEntry, DomainError>>;
  readonly search: (
    userId: UserId,
    criteria: SearchCriteria,
    limit?: number,
  ) => Promise<Result<readonly Entry[], DomainError>>;
  readonly entryLog: (
    userId: UserId,
    window: EntryLogWindow,
  ) => Promise<Result<EntryLogRead, DomainError>>;
  readonly accountTotals: (
    userId: UserId,
    range: OpenDayRange,
  ) => Promise<Result<readonly AccountSums[], DomainError>>;
  readonly monthlyAccountTotals: (
    userId: UserId,
    range: MonthRange,
  ) => Promise<Result<TrendSums, DomainError>>;
  readonly titledEntries: (
    userId: UserId,
    createdSince: Date,
  ) => Promise<Result<readonly TitledEntry[], DomainError>>;
};
