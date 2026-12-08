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
import {
  daysOfRange,
  type MonthRange,
  type MonthSums,
  type TrendSums,
} from '../domain/assets-and-liabilities-trend';
import { type Entry } from '../domain/entry';
import { type EntryLogCursor, type SearchCursor } from '../domain/entry-log';
import { type SearchCriteria } from '../domain/search-criteria';
import { type AccountSums } from '../domain/statement';
import { type EntryRepository, type FoundEntry } from '../ports/entry-repository';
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

function addLine<Sums extends AccountSums>(
  totals: Map<string, Sums>,
  key: string,
  empty: Sums,
  line: Entry['lines'][number],
): Result<void, DomainError> {
  const held = totals.get(key) ?? empty;
  const sum = addMoney(held[line.side], line.amount);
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

function repositoryOver(rows: StoredEntry[]): EntryRepository {
  const reversed = (id: EntryId): boolean => rows.some((row) => row.reverses === id);
  const shownOf = (userId: UserId): readonly Entry[] =>
    rows
      .filter(
        (row) => row.userId === userId && row.reverses === undefined && !reversed(row.entry.id),
      )
      .map((row) => row.entry);
  return {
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
    search: (userId, criteria, window) => {
      const newestFirst = shownOf(userId)
        .filter((entry) => matchesCriteria(entry, criteria))
        .toSorted(
          (first, second) =>
            second.entryDate.localeCompare(first.entryDate) ||
            second.createdAt.getTime() - first.createdAt.getTime() ||
            second.id.localeCompare(first.id),
        );
      if (window === undefined) {
        return Promise.resolve(ok({ entries: newestFirst, more: false }));
      }
      const comparedTo = (entry: Entry, cursor: SearchCursor): number =>
        entry.entryDate.localeCompare(cursor.entryDate) ||
        entry.createdAt.getTime() - cursor.createdAt.getTime() ||
        entry.id.localeCompare(cursor.id);
      if ('through' in window) {
        const reached = newestFirst.filter((entry) => comparedTo(entry, window.through) >= 0);
        const shown = reached.slice(0, window.count);
        return Promise.resolve(ok({ entries: shown, more: newestFirst.length > shown.length }));
      }
      const { after, count } = window;
      const remaining =
        after === undefined ? newestFirst : newestFirst.filter((entry) => comparedTo(entry, after) < 0);
      return Promise.resolve(
        ok({ entries: remaining.slice(0, count), more: remaining.length > count }),
      );
    },
    entryLog: (userId, window) => {
      const newestFirst = shownOf(userId).toSorted(
        (first, second) =>
          second.enteredAt.getTime() - first.enteredAt.getTime() ||
          second.id.localeCompare(first.id),
      );
      const comparedTo = (entry: Entry, cursor: EntryLogCursor): number =>
        entry.enteredAt.getTime() - cursor.enteredAt.getTime() || entry.id.localeCompare(cursor.id);
      if ('through' in window) {
        const reached = newestFirst.filter((entry) => comparedTo(entry, window.through) >= 0);
        const shown = reached.slice(0, window.count);
        return Promise.resolve(ok({ entries: shown, more: newestFirst.length > shown.length }));
      }
      const { after, count } = window;
      const remaining =
        after === undefined ? newestFirst : newestFirst.filter((entry) => comparedTo(entry, after) < 0);
      return Promise.resolve(
        ok({ entries: remaining.slice(0, count), more: remaining.length > count }),
      );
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
            const sum = addMoney(held[line.side], line.amount);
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
    titledEntries: (userId, createdSince) =>
      Promise.resolve(
        ok(
          shownOf(userId).filter(
            (entry) => entry.title !== '' && entry.createdAt.getTime() >= createdSince.getTime(),
          ),
        ),
      ),
  };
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
