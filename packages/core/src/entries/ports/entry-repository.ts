import { type DomainError, type EntryId, type Result, type UserId } from '@repo/contracts';
import { type DailySums } from '../domain/account-trend';
import { type MonthRange, type MonthSums, type TrendSums } from '../domain/assets-and-liabilities-trend';
import { type Correction } from '../domain/correction';
import { type Entry, type FoundEntry } from '../domain/entry';
import { type EntryLogWindow, type SearchWindow } from '../domain/entry-log';
import { type AccountSums } from '../domain/statement';
import { type TitledEntry } from '../domain/offered-titles';
import { type Reversal } from '../domain/reversal';
import { type AccountCriteria, type SearchCriteria } from '../domain/search-criteria';
import { type OpenDayRange } from '../domain/search-range';

export type { FoundEntry } from '../domain/entry';

export type EntryRead = {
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
  readonly findMany: (
    userId: UserId,
    ids: readonly EntryId[],
  ) => Promise<Result<readonly FoundEntry[], DomainError>>;
  readonly saveCorrections: (
    userId: UserId,
    corrections: readonly Correction[],
  ) => Promise<Result<void, DomainError>>;
  readonly search: (
    userId: UserId,
    criteria: SearchCriteria,
    window?: SearchWindow,
  ) => Promise<Result<EntryRead, DomainError>>;
  readonly countMatches: (
    userId: UserId,
    criteria: SearchCriteria,
  ) => Promise<Result<number, DomainError>>;
  readonly dailyAccountTotals: (
    userId: UserId,
    criteria: AccountCriteria,
    withOpening: boolean,
  ) => Promise<Result<DailySums, DomainError>>;
  readonly entryLog: (
    userId: UserId,
    window: EntryLogWindow,
  ) => Promise<Result<EntryRead, DomainError>>;
  readonly accountTotals: (
    userId: UserId,
    range: OpenDayRange,
  ) => Promise<Result<readonly AccountSums[], DomainError>>;
  readonly monthlyAccountTotals: (
    userId: UserId,
    range: MonthRange,
  ) => Promise<Result<TrendSums, DomainError>>;
  readonly monthlyAccountTotalsWithin: (
    userId: UserId,
    range: MonthRange,
  ) => Promise<Result<readonly MonthSums[], DomainError>>;
  readonly titledEntries: (
    userId: UserId,
    createdSince: Date,
  ) => Promise<Result<readonly TitledEntry[], DomainError>>;
};
