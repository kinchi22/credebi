import {
  domainError,
  err,
  ok,
  type AccountId,
  type DomainError,
  type EntryId,
  type Result,
  type UserId,
} from '@repo/contracts';
import { addMoney, MONEY_ZERO } from '../../money/domain/money';
import { type DailySums, type DaySums } from '../domain/account-trend';
import {
  daysOfRange,
  type MonthRange,
  type MonthSums,
  type TrendSums,
} from '../domain/assets-and-liabilities-trend';
import { type Entry } from '../domain/entry';
import {
  LOG_LATEST_FIRST,
  SEARCH_LATEST_FIRST,
  type PageWindow,
  type SearchCursor,
} from '../domain/entry-log';
import { type AccountCriteria, type SearchCriteria } from '../domain/search-criteria';
import { asPastTheLimit, NO_SUMS, type AccountSums, type SideSums } from '../domain/statement';
import { type EntryRead, type EntryRepository, type FoundEntry } from '../ports/entry-repository';
import {
  type RecordedRequestKey,
  type RequestKeyRepository,
} from '../ports/request-key-repository';
import { type UnitOfWork } from '../ports/unit-of-work';

export type StoredEntry = {
  readonly userId: UserId;
  readonly entry: Entry;
  readonly reverses?: EntryId;
};

export type StoredRequestKey = RecordedRequestKey & {
  readonly userId: UserId;
};

export type InMemoryEntries = {
  readonly rows: readonly StoredEntry[];
  readonly keys: readonly StoredRequestKey[];
  readonly entries: EntryRepository;
  readonly unitOfWork: UnitOfWork;
};

function addLine<Sums extends SideSums>(
  totals: Map<string, Sums>,
  key: string,
  empty: Sums,
  line: Entry['lines'][number],
): Result<void, DomainError> {
  const held = totals.get(key) ?? empty;
  const sum = asPastTheLimit(addMoney(held[line.side], line.amount));
  if (!sum.ok) {
    return sum;
  }
  totals.set(key, { ...held, [line.side]: sum.value });
  return ok(undefined);
}

function monthlyTotals(entries: readonly Entry[], range: MonthRange): Result<TrendSums, DomainError> {
  const days = daysOfRange(range);
  const opening = new Map<string, AccountSums>();
  const months = new Map<string, MonthSums>();
  for (const entry of entries) {
    if (entry.entryDate <= days.to) {
      const month = entry.entryDate.slice(0, 7);
      for (const line of entry.lines) {
        const empty = { account: line.account, debit: MONEY_ZERO, credit: MONEY_ZERO };
        const added =
          entry.entryDate < days.from
            ? addLine(opening, line.account, empty, line)
            : addLine(months, `${month} ${line.account}`, { ...empty, month }, line);
        if (!added.ok) {
          return added;
        }
      }
    }
  }
  return ok({ opening: [...opening.values()], months: [...months.values()] });
}

function matchesCriteria(entry: Entry, criteria: SearchCriteria): boolean {
  const { from, to, account, title, memo } = criteria;
  return (
    (from === undefined || entry.entryDate >= from) &&
    (to === undefined || entry.entryDate <= to) &&
    (account === undefined || entry.lines.some((line) => line.account === account)) &&
    (title === undefined || entry.title.toLowerCase() === title.toLowerCase()) &&
    (memo === undefined || entry.memo.toLowerCase().includes(memo.toLowerCase()))
  );
}

const OPENING = 'opening';

function dailyTotals(
  shown: readonly Entry[],
  criteria: AccountCriteria,
  withOpening: boolean,
): Result<DailySums, DomainError> {
  const { from, ...unbounded } = criteria;
  const matching = shown.filter((entry) => matchesCriteria(entry, withOpening ? unbounded : criteria));
  if (from !== undefined && matching.every((entry) => entry.entryDate < from)) {
    return ok({ opening: NO_SUMS, days: [] });
  }
  const opening = new Map<string, SideSums>();
  const days = new Map<string, DaySums>();
  for (const entry of matching) {
    for (const line of entry.lines.filter((named) => named.account === criteria.account)) {
      const day = entry.entryDate;
      const added =
        from !== undefined && day < from
          ? addLine(opening, OPENING, NO_SUMS, line)
          : addLine(days, day, { day, ...NO_SUMS }, line);
      if (!added.ok) {
        return added;
      }
    }
  }
  return ok({ opening: opening.get(OPENING) ?? NO_SUMS, days: [...days.values()] });
}

function comparedBy<Key extends keyof SearchCursor>(keys: readonly Key[]) {
  const ranked = (value: string | Date): string =>
    value instanceof Date ? value.toISOString() : value;
  return (first: Pick<SearchCursor, Key>, second: Pick<SearchCursor, Key>): number =>
    keys.reduce(
      (compared, key) => compared || ranked(first[key]).localeCompare(ranked(second[key])),
      0,
    );
}

const comparedInLog = comparedBy(LOG_LATEST_FIRST);

const comparedInSearch = comparedBy(SEARCH_LATEST_FIRST);

function windowOf<Cursor>(
  newestFirst: readonly Entry[],
  window: PageWindow<Cursor>,
  comparedTo: (entry: Entry, cursor: Cursor) => number,
): EntryRead {
  if ('through' in window) {
    const reached = newestFirst.filter((entry) => comparedTo(entry, window.through) >= 0);
    const shown = reached.slice(0, window.count);
    return { entries: shown, more: newestFirst.length > shown.length };
  }
  const { after, count } = window;
  const remaining =
    after === undefined ? newestFirst : newestFirst.filter((entry) => comparedTo(entry, after) < 0);
  return { entries: remaining.slice(0, count), more: remaining.length > count };
}

function repositoryOver(rows: StoredEntry[]): EntryRepository {
  const reversed = (id: EntryId): boolean => rows.some((row) => row.reverses === id);
  const shownOf = (userId: UserId): readonly Entry[] =>
    rows
      .filter(
        (row) => row.userId === userId && row.reverses === undefined && !reversed(row.entry.id),
      )
      .map((row) => row.entry);
  const repository: EntryRepository = {
    save: (userId, entry) => {
      rows.push({ userId, entry });
      return Promise.resolve(ok(undefined));
    },
    saveReversal: (userId, reversal) => {
      if (reversed(reversal.reverses)) {
        return Promise.resolve(err(domainError('CONFLICT', 'Reversed already.')));
      }
      rows.push({ userId, entry: reversal, reverses: reversal.reverses });
      return Promise.resolve(ok(undefined));
    },
    find: (userId, id): Promise<Result<FoundEntry, DomainError>> => {
      const row = rows.find(
        (candidate) =>
          candidate.entry.id === id &&
          candidate.userId === userId &&
          candidate.reverses === undefined,
      );
      return Promise.resolve(
        row === undefined
          ? err(domainError('NOT_FOUND', 'No such entry.'))
          : ok({ entry: row.entry, reversed: reversed(id) }),
      );
    },
    findMany: async (userId, ids) => {
      const found = await Promise.all(ids.map((id) => repository.find(userId, id)));
      return ok(found.flatMap((one) => (one.ok ? [one.value] : [])));
    },
    saveCorrections: async (userId, corrections) => {
      for (const { reversal, replacement } of corrections) {
        const reversing = await repository.saveReversal(userId, reversal);
        if (!reversing.ok) {
          return reversing;
        }
        await repository.save(userId, replacement);
      }
      return ok(undefined);
    },
    search: (userId, criteria, window) => {
      const newestFirst = shownOf(userId)
        .filter((entry) => matchesCriteria(entry, criteria))
        .toSorted((first, second) => comparedInSearch(second, first));
      if (window === undefined) {
        return Promise.resolve(ok({ entries: newestFirst, more: false }));
      }
      return Promise.resolve(ok(windowOf(newestFirst, window, comparedInSearch)));
    },
    countMatches: (userId, criteria) =>
      Promise.resolve(
        ok(shownOf(userId).filter((entry) => matchesCriteria(entry, criteria)).length),
      ),
    dailyAccountTotals: (userId, criteria, withOpening) =>
      Promise.resolve(dailyTotals(shownOf(userId), criteria, withOpening)),
    entryLog: (userId, window) => {
      const newestFirst = shownOf(userId).toSorted((first, second) => comparedInLog(second, first));
      return Promise.resolve(ok(windowOf(newestFirst, window, comparedInLog)));
    },
    accountTotals: (userId, range): Promise<Result<readonly AccountSums[], DomainError>> => {
      const totals = new Map<AccountId, AccountSums>();
      for (const entry of shownOf(userId)) {
        const started = range.from === undefined || range.from <= entry.entryDate;
        if (started && entry.entryDate <= range.to) {
          for (const line of entry.lines) {
            const held = totals.get(line.account) ?? {
              account: line.account,
              debit: MONEY_ZERO,
              credit: MONEY_ZERO,
            };
            const sum = asPastTheLimit(addMoney(held[line.side], line.amount));
            if (!sum.ok) {
              return Promise.resolve(sum);
            }
            totals.set(line.account, { ...held, [line.side]: sum.value });
          }
        }
      }
      return Promise.resolve(ok([...totals.values()]));
    },
    monthlyAccountTotals: (userId, range) => Promise.resolve(monthlyTotals(shownOf(userId), range)),
    monthlyAccountTotalsWithin: (userId, range) => {
      const { from } = daysOfRange(range);
      const totals = monthlyTotals(shownOf(userId).filter((entry) => entry.entryDate >= from), range);
      return Promise.resolve(totals.ok ? ok(totals.value.months) : totals);
    },
    titledEntries: (userId, createdSince) =>
      Promise.resolve(
        ok(
          shownOf(userId).filter(
            (entry) => entry.title !== '' && entry.createdAt.getTime() >= createdSince.getTime(),
          ),
        ),
      ),
  };
  return repository;
}

function requestKeysOver(keys: StoredRequestKey[]): RequestKeyRepository {
  const held = (userId: UserId, requestKey: string): StoredRequestKey | undefined =>
    keys.find((key) => key.userId === userId && key.requestKey === requestKey);
  return {
    find: (userId, requestKey) => Promise.resolve(ok(held(userId, requestKey)?.entryId)),
    record: (userId, recorded) => {
      if (held(userId, recorded.requestKey) !== undefined) {
        return Promise.resolve(err(domainError('CONFLICT', `Request key "${recorded.requestKey}" is used already.`)));
      }
      keys.push({ userId, ...recorded });
      return Promise.resolve(ok(undefined));
    },
  };
}

export function inMemoryEntries(inTransaction: Partial<EntryRepository> = {}): InMemoryEntries {
  const rows: StoredEntry[] = [];
  const keys: StoredRequestKey[] = [];
  return {
    rows,
    keys,
    entries: repositoryOver(rows),
    unitOfWork: {
      run: async (work) => {
        const working = [...rows];
        const workingKeys = [...keys];
        const done = await work(
          { ...repositoryOver(working), ...inTransaction },
          requestKeysOver(workingKeys),
        );
        if (done.ok) {
          rows.splice(0, rows.length, ...working);
          keys.splice(0, keys.length, ...workingKeys);
        }
        return done;
      },
    },
  };
}
