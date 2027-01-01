import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  getTableColumns,
  sql,
  type SQL,
} from 'drizzle-orm';
import { type NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import { QueryBuilder, type PgDatabase } from 'drizzle-orm/pg-core';
import {
  domainError,
  err,
  ok,
  sideSchema,
  type AccountId,
  type DomainError,
  type EntryId,
  type Err,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema, type Schema } from '@repo/db';
import { type NamedAccount } from '../../accounts/domain/account';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { money } from '../../money/domain/money';
import {
  daysOfRange,
  type MonthRange,
  type MonthSums,
  type TrendSums,
} from '../domain/assets-and-liabilities-trend';
import { type Correction } from '../domain/correction';
import { entryNotFound, makeEntry, notInChart, type Entry, type EntryDraft } from '../domain/entry';
import {
  LOG_LATEST_FIRST,
  SEARCH_LATEST_FIRST,
  type EntryLogWindow,
  type SearchCursor,
  type SearchWindow,
} from '../domain/entry-log';
import { NO_SUMS, type AccountSums, type SideSums } from '../domain/statement';
import { type TitledEntry, type TitledLine } from '../domain/offered-titles';
import { type DailySums, type DaySums } from '../domain/account-trend';
import { type AccountCriteria, type SearchCriteria } from '../domain/search-criteria';
import { type OpenDayRange } from '../domain/search-range';
import { reversedAlready, type Reversal } from '../domain/reversal';
import { reversed, shownEntry } from './shown-entry';
import { type EntryRead, type EntryRepository, type FoundEntry } from '../ports/entry-repository';

export type PostgresEntryRepository = EntryRepository & {
  readonly close: () => Promise<void>;
};

export type PostgresExecutor = PgDatabase<NodePgQueryResultHKT, Schema>;

type EntryRow = typeof schema.entries.$inferSelect;
type MonthlySum = AccountSums & { readonly month: string | null };
type SummedRow = { readonly side: string; readonly amount: string };

type LineRow = {
  readonly entryId: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly side: string;
  readonly amount: number;
};

const LINE_COLUMNS = {
  entryId: schema.entryLines.entryId,
  accountId: schema.accounts.id,
  accountName: schema.accounts.name,
  side: schema.entryLines.side,
  amount: schema.entryLines.amount,
};

export async function unheldAccount(
  transaction: PostgresExecutor,
  userId: UserId,
  accounts: readonly AccountId[],
): Promise<AccountId | undefined> {
  const named = [...new Set(accounts)].toSorted();
  const held = await transaction
    .select({ id: schema.accounts.id })
    .from(schema.accounts)
    .where(
      and(
        inArray(schema.accounts.id, named),
        eq(schema.accounts.userId, userId),
        isNull(schema.accounts.removedAt),
      ),
    )
    .orderBy(asc(schema.accounts.id))
    .for('share');
  const heldIds = new Set<string>(held.map((row) => row.id));
  return named.find((account) => !heldIds.has(account));
}

export const entryRow = (
  userId: UserId,
  entry: Entry,
  reverses: EntryId | null,
): typeof schema.entries.$inferInsert => ({
  id: entry.id,
  userId,
  entryDate: entry.entryDate,
  title: entry.title,
  memo: entry.memo,
  createdAt: entry.createdAt,
  enteredAt: entry.enteredAt,
  reversesEntryId: reverses,
});

export const entryLineRows = (
  userId: UserId,
  entry: Entry,
): (typeof schema.entryLines.$inferInsert)[] =>
  entry.lines.map((line, index) => ({
    entryId: entry.id,
    lineNumber: index + 1,
    accountId: line.account,
    userId,
    side: line.side,
    amount: line.amount,
  }));

const ROWS_PER_INSERT = 5000;

const inBatches = <Row>(rows: readonly Row[]): Row[][] =>
  Array.from({ length: Math.ceil(rows.length / ROWS_PER_INSERT) }, (_, index) =>
    rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT),
  );

function groupedByEntry(lineRows: readonly LineRow[]): ReadonlyMap<string, LineRow[]> {
  const linesByEntry = new Map<string, LineRow[]>();
  for (const line of lineRows) {
    const lines = linesByEntry.get(line.entryId) ?? [];
    lines.push(line);
    linesByEntry.set(line.entryId, lines);
  }
  return linesByEntry;
}

function latestFirst<Key extends keyof SearchCursor>(keys: readonly Key[]) {
  const row = (parts: readonly SQL[]): SQL => sql`(${sql.join([...parts], sql`, `)})`;
  const columns = row(keys.map((key) => sql`${schema.entries[key]}`));
  const bound = (cursor: Pick<SearchCursor, Key>): SQL =>
    row(keys.map((key) => sql`${sql.param(cursor[key], schema.entries[key])}`));
  return {
    sort: keys.map((key) => desc(schema.entries[key])),
    olderThan: (cursor: Pick<SearchCursor, Key>): SQL => sql`${columns} < ${bound(cursor)}`,
    through: (cursor: Pick<SearchCursor, Key>): SQL => sql`${columns} >= ${bound(cursor)}`,
  };
}

const LOG_ORDER = latestFirst(LOG_LATEST_FIRST);

const SEARCH_ORDER = latestFirst(SEARCH_LATEST_FIRST);

export function createPostgresEntryRepository(
  connectionString: string,
  logger: Logger,
): PostgresEntryRepository {
  const { database, close } = createDatabase(connectionString);
  return { ...postgresEntriesOn(database, logger), close };
}

export function postgresEntriesOn(database: PostgresExecutor, logger: Logger): EntryRepository {
  const insert = async (
    transaction: PostgresExecutor,
    userId: UserId,
    entry: Entry,
    reverses: EntryId | null,
  ): Promise<void> => {
    await transaction.insert(schema.entries).values(entryRow(userId, entry, reverses));
    await transaction.insert(schema.entryLines).values(entryLineRows(userId, entry));
  };

  const logSaveFailed = (entry: Entry, error: unknown, message: string): void => {
    logger.error(
      { event: 'entries.save_failed', entryId: entry.id, error: describeError(error) },
      message,
    );
  };

  const restoreOrReport = (
    row: EntryRow,
    lineRows: readonly LineRow[],
  ): Result<Entry, DomainError> => {
    const entry = restore(row, lineRows);
    if (!entry.ok) {
      logger.error(
        { event: 'entries.stored_entry_invalid', entryId: row.id, reason: entry.error.message },
        'A stored entry breaks a rule, so the read did not answer.',
      );
    }
    return entry;
  };

  const storedInvalid = (
    event: string,
    ids: { readonly accountId?: string; readonly entryId?: string },
    message: string,
  ): Err<DomainError> => {
    logger.error({ event, ...ids }, 'A stored record breaks a rule, so the read did not answer.');
    return unavailable(message);
  };

  const readEntries = async (
    matching: SQL | undefined,
    order: readonly SQL[],
    failedEvent: string,
    limit?: number,
  ): Promise<Result<readonly Entry[], DomainError>> => {
    let entryRows: EntryRow[];
    let lineRows: LineRow[];
    try {
      const ordered = database
        .select()
        .from(schema.entries)
        .where(matching)
        .orderBy(...order);
      entryRows = await (limit === undefined ? ordered : ordered.limit(limit));
      const linesOf =
        limit === undefined
          ? matching
          : inArray(
              schema.entries.id,
              entryRows.map((row) => row.id),
            );
      lineRows = await database
        .select(LINE_COLUMNS)
        .from(schema.entryLines)
        .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.entryLines.accountId))
        .where(linesOf)
        .orderBy(asc(schema.entryLines.entryId), asc(schema.entryLines.lineNumber));
    } catch (error) {
      logger.error(
        { event: failedEvent, error: describeError(error) },
        'The entries could not be read.',
      );
      return unavailable('The entries could not be read.');
    }

    const linesByEntry = groupedByEntry(lineRows);

    const entries: Entry[] = [];
    for (const row of entryRows) {
      const entry = restoreOrReport(row, linesByEntry.get(row.id) ?? []);
      if (!entry.ok) {
        return entry;
      }
      entries.push(entry.value);
    }
    return ok(entries);
  };

  const readWindow = async <Cursor>(
    window: ({ readonly count: number } & ({ readonly after?: Cursor } | { readonly through: Cursor })) | undefined,
    order: {
      readonly olderThan: (cursor: Cursor | Entry) => SQL;
      readonly through: (cursor: Cursor) => SQL;
    },
    readPage: (
      matching: SQL | undefined,
      limit?: number,
    ) => Promise<Result<readonly Entry[], DomainError>>,
  ): Promise<Result<EntryRead, DomainError>> => {
    if (window === undefined) {
      const everything = await readPage(undefined);
      return everything.ok ? ok({ entries: everything.value, more: false }) : everything;
    }
    const { count } = window;
    if ('through' in window) {
      const read = await readPage(order.through(window.through), count + 1);
      if (!read.ok) {
        return read;
      }
      if (read.value.length > count) {
        return ok({ entries: read.value.slice(0, count), more: true });
      }
      const last = read.value.at(-1);
      const beyond = await readPage(last === undefined ? undefined : order.olderThan(last), 1);
      return beyond.ok ? ok({ entries: read.value, more: beyond.value.length > 0 }) : beyond;
    }
    const { after } = window;
    const read = await readPage(after === undefined ? undefined : order.olderThan(after), count + 1);
    return read.ok
      ? ok({ entries: read.value.slice(0, count), more: read.value.length > count })
      : read;
  };

  const readFound = async (
    userId: UserId,
    ids: readonly EntryId[],
    failure: { readonly event: string; readonly entryId?: EntryId },
    answered: string,
  ): Promise<Result<readonly FoundEntry[], DomainError>> => {
    let entryRows: (EntryRow & { readonly reversed: boolean })[];
    let lineRows: LineRow[];
    try {
      entryRows = await database
        .select({
          ...getTableColumns(schema.entries),
          reversed: reversed(schema.entries.id).mapWith(Boolean),
        })
        .from(schema.entries)
        .where(
          and(
            inArray(schema.entries.id, [...ids]),
            eq(schema.entries.userId, userId),
            isNull(schema.entries.reversesEntryId),
          ),
        );
      lineRows = await database
        .select(LINE_COLUMNS)
        .from(schema.entryLines)
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.entryLines.accountId))
        .where(inArray(schema.entryLines.entryId, entryRows.map((row) => row.id)))
        .orderBy(asc(schema.entryLines.entryId), asc(schema.entryLines.lineNumber));
    } catch (error) {
      logger.error({ ...failure, error: describeError(error) }, answered);
      return unavailable(answered);
    }

    const linesByEntry = groupedByEntry(lineRows);
    const found: FoundEntry[] = [];
    for (const row of entryRows) {
      const entry = restoreOrReport(row, linesByEntry.get(row.id) ?? []);
      if (!entry.ok) {
        return entry;
      }
      found.push({ entry: entry.value, reversed: row.reversed });
    }
    return ok(found);
  };

  const summedBySide = <Row extends SummedRow, Named extends object>(
    rows: readonly Row[],
    invalidEvent: string,
    grouped: (row: Row) => { readonly account: AccountId; readonly key: string; readonly named: Named },
  ): Result<readonly (Named & SideSums)[], DomainError> => {
    const totals = new Map<string, Named & SideSums>();
    for (const row of rows) {
      const { account, key, named } = grouped(row);
      const side = sideSchema.safeParse(row.side);
      const amount = money(Number(row.amount));
      if (!side.success) {
        return storedInvalid(invalidEvent, { accountId: account }, `Account ${account} has a line on no valid side.`);
      }
      if (!amount.ok) {
        return err(domainError('INVALID_AMOUNT', `Account ${account} sums past what an amount can hold.`));
      }
      const held = totals.get(key) ?? { ...named, ...NO_SUMS };
      totals.set(key, { ...held, [side.data]: amount.value });
    }
    return ok([...totals.values()]);
  };

  const monthlySums = async (
      userId: UserId,
      range: MonthRange,
      bound?: SQL,
    ): Promise<Result<readonly MonthlySum[], DomainError>> => {
      const days = daysOfRange(range);
      const dated = database
        .select({
          accountId: schema.entryLines.accountId,
          side: schema.entryLines.side,
          amount: schema.entryLines.amount,
          month: sql<string | null>`case when ${schema.entries.entryDate} < ${days.from} then null
            else to_char(${schema.entries.entryDate}, 'YYYY-MM') end`.as('month'),
        })
        .from(schema.entryLines)
        .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
        .where(
          and(
            eq(schema.entries.userId, userId),
            shownEntry(),
            bound,
            lte(schema.entries.entryDate, days.to),
          ),
        )
        .as('dated');
      let rows: {
        readonly accountId: string;
        readonly side: string;
        readonly month: string | null;
        readonly amount: string;
      }[];
      try {
        rows = await database
          .select({
            accountId: dated.accountId,
            side: dated.side,
            month: dated.month,
            amount: sql<string>`sum(${dated.amount})::text`,
          })
          .from(dated)
          .groupBy(dated.accountId, dated.side, dated.month)
          .orderBy(asc(dated.month), asc(dated.accountId), asc(dated.side));
      } catch (error) {
        logger.error(
          { event: 'entries.monthly_account_totals_failed', error: describeError(error) },
          'The monthly Account totals could not be read.',
        );
        return unavailable('The monthly Account totals could not be read.');
      }

      return summedBySide(rows, 'entries.stored_monthly_totals_invalid', (row) => {
        const account = row.accountId as AccountId;
        return { account, key: `${String(row.month)} ${account}`, named: { month: row.month, account } };
      });
    };

  return {
    save: async (userId: UserId, entry: Entry): Promise<Result<void, DomainError>> => {
      try {
        const unheld = await database.transaction(async (transaction) => {
          const account = await unheldAccount(
            transaction,
            userId,
            entry.lines.map((line) => line.account),
          );
          if (account === undefined) {
            await insert(transaction, userId, entry, null);
          }
          return account;
        });
        return unheld === undefined ? ok(undefined) : notInChart(unheld);
      } catch (error) {
        logSaveFailed(entry, error, 'An entry could not be stored.');
        return unavailable('The entry could not be stored.');
      }
    },

    saveReversal: async (
      userId: UserId,
      reversal: Reversal,
    ): Promise<Result<void, DomainError>> => {
      try {
        await database.transaction((transaction) =>
          insert(transaction, userId, reversal, reversal.reverses),
        );
        return ok(undefined);
      } catch (error) {
        if (violates(error, REVERSED_ONCE)) {
          return reversedAlready(reversal.reverses);
        }
        logSaveFailed(reversal, error, 'A reversal could not be stored.');
        return unavailable('The reversal could not be stored.');
      }
    },

    find: async (userId: UserId, id: EntryId): Promise<Result<FoundEntry, DomainError>> => {
      const found = await readFound(userId, [id], { event: 'entries.find_failed', entryId: id }, 'The entry could not be read.');
      if (!found.ok) {
        return found;
      }
      const [first] = found.value;
      return first === undefined ? entryNotFound(id) : ok(first);
    },

    findMany: (userId: UserId, ids: readonly EntryId[]): Promise<Result<readonly FoundEntry[], DomainError>> =>
      readFound(userId, ids, { event: 'entries.find_many_failed' }, 'The entries could not be read.'),

    saveCorrections: async (
      userId: UserId,
      corrections: readonly Correction[],
    ): Promise<Result<void, DomainError>> => {
      const ordered = corrections.toSorted((first, second) =>
        first.reversal.reverses.localeCompare(second.reversal.reverses),
      );
      const rows = ordered.flatMap(({ reversal, replacement }) => [
        entryRow(userId, reversal, reversal.reverses),
        entryRow(userId, replacement, null),
      ]);
      const lineRows = ordered.flatMap(({ reversal, replacement }) => [
        ...entryLineRows(userId, reversal),
        ...entryLineRows(userId, replacement),
      ]);
      try {
        const unheld = await unheldAccount(
          database,
          userId,
          ordered.flatMap(({ replacement }) => replacement.lines.map((line) => line.account)),
        );
        if (unheld !== undefined) {
          return notInChart(unheld);
        }
        for (const batch of inBatches(rows)) {
          await database.insert(schema.entries).values(batch);
        }
        for (const batch of inBatches(lineRows)) {
          await database.insert(schema.entryLines).values(batch);
        }
        return ok(undefined);
      } catch (error) {
        if (violates(error, REVERSED_ONCE)) {
          return err(domainError('CONFLICT', 'One of the entries is reversed already.'));
        }
        logger.error(
          { event: 'entries.save_corrections_failed', error: describeError(error) },
          'The corrections could not be stored.',
        );
        return unavailable('The corrections could not be stored.');
      }
    },

    search: (
      userId: UserId,
      criteria: SearchCriteria,
      window?: SearchWindow,
    ): Promise<Result<EntryRead, DomainError>> => {
      const readSearch = (after: SQL | undefined, limit?: number) =>
        readEntries(
          and(matches(userId, criteria), after),
          SEARCH_ORDER.sort,
          'entries.search_failed',
          limit,
        );
      return readWindow(window, SEARCH_ORDER, readSearch);
    },

    countMatches: async (
      userId: UserId,
      criteria: SearchCriteria,
    ): Promise<Result<number, DomainError>> => {
      try {
        const [row] = await database
          .select({ found: count() })
          .from(schema.entries)
          .where(matches(userId, criteria));
        return ok(row?.found ?? 0);
      } catch (error) {
        logger.error(
          { event: 'entries.count_matches_failed', error: describeError(error) },
          'The entries matching a search could not be counted.',
        );
        return unavailable('The entries matching a search could not be counted.');
      }
    },

    dailyAccountTotals: async (
      userId: UserId,
      criteria: AccountCriteria,
      withOpening: boolean,
    ): Promise<Result<DailySums, DomainError>> => {
      const { from, ...unbounded } = criteria;
      const dated = database
        .select({
          side: schema.entryLines.side,
          amount: schema.entryLines.amount,
          day: dayFrom(from).as('day'),
        })
        .from(schema.entryLines)
        .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
        .where(
          and(
            matches(userId, withOpening ? unbounded : criteria),
            eq(schema.entryLines.accountId, criteria.account),
          ),
        )
        .as('dated');
      let rows: { readonly day: string | null; readonly side: string; readonly amount: string }[];
      try {
        rows = await database
          .select({
            day: dated.day,
            side: dated.side,
            amount: sql<string>`sum(${dated.amount})::text`,
          })
          .from(dated)
          .groupBy(dated.day, dated.side)
          .orderBy(asc(dated.day), asc(dated.side));
      } catch (error) {
        logger.error(
          { event: 'entries.daily_account_totals_failed', error: describeError(error) },
          'The daily Account totals could not be read.',
        );
        return unavailable('The daily Account totals could not be read.');
      }

      if (rows.every(({ day }) => day === null)) {
        return ok({ opening: NO_SUMS, days: [] });
      }

      const read = summedBySide(rows, 'entries.stored_daily_totals_invalid', ({ day }) => ({
        account: criteria.account,
        key: String(day),
        named: { day },
      }));
      if (!read.ok) {
        return read;
      }
      let opening = NO_SUMS;
      const days: DaySums[] = [];
      for (const { day, ...sums } of read.value) {
        if (day === null) {
          opening = sums;
        } else {
          days.push({ day, ...sums });
        }
      }
      return ok({ opening, days });
    },

    entryLog: (
      userId: UserId,
      window: EntryLogWindow,
    ): Promise<Result<EntryRead, DomainError>> =>
      readWindow(window, LOG_ORDER, (matching, limit) =>
        readEntries(
          and(eq(schema.entries.userId, userId), shownEntry(), matching),
          LOG_ORDER.sort,
          'entries.entry_log_failed',
          limit,
        ),
      ),

    accountTotals: async (
      userId: UserId,
      range: OpenDayRange,
    ): Promise<Result<readonly AccountSums[], DomainError>> => {
      let rows: { readonly accountId: string; readonly side: string; readonly amount: string }[];
      try {
        rows = await database
          .select({
            accountId: schema.entryLines.accountId,
            side: schema.entryLines.side,
            amount: sql<string>`sum(${schema.entryLines.amount})::text`,
          })
          .from(schema.entryLines)
          .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
          .where(
            and(
              eq(schema.entries.userId, userId),
              shownEntry(),
              range.from === undefined ? undefined : gte(schema.entries.entryDate, range.from),
              lte(schema.entries.entryDate, range.to),
            ),
          )
          .groupBy(schema.entryLines.accountId, schema.entryLines.side)
          .orderBy(asc(schema.entryLines.accountId), asc(schema.entryLines.side));
      } catch (error) {
        logger.error(
          { event: 'entries.account_totals_failed', error: describeError(error) },
          'The Account totals could not be read.',
        );
        return unavailable('The Account totals could not be read.');
      }

      return summedBySide(rows, 'entries.stored_totals_invalid', (row) => {
        const account = row.accountId as AccountId;
        return { account, key: account, named: { account } };
      });
    },

    monthlyAccountTotals: async (
      userId: UserId,
      range: MonthRange,
    ): Promise<Result<TrendSums, DomainError>> => {
      const read = await monthlySums(userId, range);
      if (!read.ok) {
        return read;
      }
      const opening: AccountSums[] = [];
      const months: MonthSums[] = [];
      for (const { month, ...sums } of read.value) {
        if (month === null) {
          opening.push(sums);
        } else {
          months.push({ month, ...sums });
        }
      }
      return ok({ opening, months });
    },

    monthlyAccountTotalsWithin: async (
      userId: UserId,
      range: MonthRange,
    ): Promise<Result<readonly MonthSums[], DomainError>> => {
      const read = await monthlySums(userId, range, gte(schema.entries.entryDate, daysOfRange(range).from));
      return read.ok
        ? ok(read.value.flatMap(({ month, ...sums }) => (month === null ? [] : [{ month, ...sums }])))
        : read;
    },

    titledEntries: async (
      userId: UserId,
      createdSince: Date,
    ): Promise<Result<readonly TitledEntry[], DomainError>> => {
      const titled = and(
        eq(schema.entries.userId, userId),
        shownEntry(),
        ne(schema.entries.title, ''),
        gte(schema.entries.createdAt, createdSince),
      );
      let entryRows: Pick<EntryRow, 'id' | 'title' | 'createdAt'>[];
      let lineRows: Omit<LineRow, 'accountName'>[];
      try {
        entryRows = await database
          .select({
            id: schema.entries.id,
            title: schema.entries.title,
            createdAt: schema.entries.createdAt,
          })
          .from(schema.entries)
          .where(titled);
        lineRows = await database
          .select({
            entryId: schema.entryLines.entryId,
            accountId: schema.entryLines.accountId,
            side: schema.entryLines.side,
            amount: schema.entryLines.amount,
          })
          .from(schema.entryLines)
          .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
          .where(titled)
          .orderBy(asc(schema.entryLines.entryId), asc(schema.entryLines.lineNumber));
      } catch (error) {
        logger.error(
          { event: 'entries.titles_failed', error: describeError(error) },
          'The Titles could not be read.',
        );
        return unavailable('The Titles could not be read.');
      }

      const linesByEntry = new Map<string, TitledLine[]>();
      for (const line of lineRows) {
        const side = sideSchema.safeParse(line.side);
        const amount = money(line.amount);
        if (!side.success || !amount.ok) {
          return storedInvalid('entries.stored_title_line_invalid', { entryId: line.entryId }, `Stored entry ${line.entryId} has a line with no valid side or amount.`);
        }
        const lines = linesByEntry.get(line.entryId) ?? [];
        lines.push({ account: line.accountId as AccountId, side: side.data, amount: amount.value });
        linesByEntry.set(line.entryId, lines);
      }
      return ok(
        entryRows.map((row) => ({
          id: row.id as EntryId,
          title: row.title,
          createdAt: row.createdAt,
          lines: linesByEntry.get(row.id) ?? [],
        })),
      );
    },
  };
}

const unavailable = (message: string): Err<DomainError> =>
  err(domainError('DEPENDENCY_UNAVAILABLE', message));

const REVERSED_ONCE = 'entries_reverses_entry_id_unique';

function violates(thrown: unknown, constraint: string): boolean {
  let current: unknown = thrown;
  while (current instanceof Error) {
    if (Reflect.get(current, 'constraint') === constraint) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

function matches(userId: UserId, criteria: SearchCriteria): SQL | undefined {
  return and(
    eq(schema.entries.userId, userId),
    shownEntry(),
    ...(criteria.from === undefined ? [] : [gte(schema.entries.entryDate, criteria.from)]),
    ...(criteria.to === undefined ? [] : [lte(schema.entries.entryDate, criteria.to)]),
    ...(criteria.account === undefined ? [] : [touches(criteria.account)]),
    ...(criteria.title === undefined ? [] : [eq(foldedTitle(), sql`lower(${criteria.title})`)]),
    ...(criteria.memo === undefined ? [] : [ilike(schema.entries.memo, containing(criteria.memo))]),
  );
}

function dayFrom(from: string | undefined): SQL<string | null> {
  const day = sql<string>`to_char(${schema.entries.entryDate}, 'YYYY-MM-DD')`;
  return from === undefined ? day : sql`case when ${schema.entries.entryDate} < ${from} then null else ${day} end`;
}

function foldedTitle(): SQL {
  return sql`lower(${schema.entries.title})`;
}

const LIKE_ESCAPE = '\\';

const LIKE_SPECIAL = new Set([LIKE_ESCAPE, '%', '_']);

function containing(term: string): string {
  let literal = '';
  for (const character of term) {
    literal += LIKE_SPECIAL.has(character) ? `${LIKE_ESCAPE}${character}` : character;
  }
  return `%${literal}%`;
}

function touches(account: AccountId): SQL {
  return exists(
    new QueryBuilder()
      .select({ entryId: schema.entryLines.entryId })
      .from(schema.entryLines)
      .where(
        and(
          eq(schema.entryLines.entryId, schema.entries.id),
          eq(schema.entryLines.accountId, account),
        ),
      ),
  );
}

function restore(row: EntryRow, lineRows: readonly LineRow[]): Result<Entry, DomainError> {
  const lines: EntryDraft['lines'][number][] = [];
  const names = new Map<string, NamedAccount>();
  for (const line of lineRows) {
    const side = sideSchema.safeParse(line.side);
    const amount = money(line.amount);
    if (!side.success || !amount.ok) {
      return unavailable(`Stored entry ${row.id} has a line with no valid side or amount.`);
    }
    const account = line.accountId as AccountId;
    names.set(account, { id: account, name: line.accountName });
    lines.push({ account, side: side.data, amount: amount.value });
  }

  const entry = makeEntry(
    { entryDate: row.entryDate, title: row.title, memo: row.memo, lines },
    { id: row.id as EntryId, createdAt: row.createdAt, enteredAt: row.enteredAt },
    names,
  );
  return entry.ok
    ? entry
    : unavailable(`Stored entry ${row.id} breaks a rule: ${entry.error.message}`);
}
