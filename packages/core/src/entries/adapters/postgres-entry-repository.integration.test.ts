import { sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  ok,
  type AccountId,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { accountTrend } from '../domain/account-trend';
import { type MonthRange, type MonthSums, type TrendSums } from '../domain/assets-and-liabilities-trend';
import { makeEntry, type Entry, type EntryDraft } from '../domain/entry';
import { makeReversal, type Reversal } from '../domain/reversal';
import { NO_CRITERIA, type AccountCriteria, type SearchCriteria } from '../domain/search-criteria';
import { type OpenDayRange } from '../domain/search-range';
import { createPostgresEntryRepository } from './postgres-entry-repository';
import { createPostgresUnitOfWork } from './postgres-unit-of-work';
import { createPostgresLockWatch } from '../../accounts/adapters/postgres-lock-watch';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const UNREACHABLE_URL = 'postgresql://absent:absent@127.0.0.1:1/absent';

const logged: LogFields[] = [];
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
  },
  warn: (fields) => {
    logged.push(fields);
  },
  info: (fields) => {
    logged.push(fields);
  },
};

const repository = createPostgresEntryRepository(databaseUrl, logger);
const dead = createPostgresEntryRepository(UNREACHABLE_URL, logger);
const unitOfWork = createPostgresUnitOfWork(databaseUrl, logger);
const deadUnitOfWork = createPostgresUnitOfWork(UNREACHABLE_URL, logger);
const { database, close } = createDatabase(databaseUrl);

const locks = createPostgresLockWatch(databaseUrl);

afterAll(() => locks.close());

afterAll(async () => {
  await Promise.all([
    repository.close(),
    dead.close(),
    unitOfWork.close(),
    deadUnitOfWork.close(),
    close(),
  ]);
});

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const PAYABLE = '01920000-0000-7000-8000-00000000c002' as AccountId;
const CAPITAL = '01920000-0000-7000-8000-00000000c003' as AccountId;
const SALES = '01920000-0000-7000-8000-00000000c004' as AccountId;
const EXPENSES = '01920000-0000-7000-8000-00000000c005' as AccountId;

const ADAS_CHART = [
  [CASH, 'asset', 'Cash'],
  [PAYABLE, 'liability', 'Accounts payable'],
  [CAPITAL, 'equity', 'Capital'],
  [SALES, 'revenue', 'Sales'],
  [EXPENSES, 'expense', 'Expenses'],
] as const;

const graceAccount = (account: AccountId): AccountId =>
  account.replace('-00000000c', '-00000000f') as AccountId;

const GRACES_CHART = ADAS_CHART.map(
  ([id, accountType, name]) => [graceAccount(id), accountType, name] as const,
);

const NAMES = new Map(
  [...ADAS_CHART, ...GRACES_CHART].map(([id, , name]) => [id, { id, name }]),
);

beforeEach(async () => {
  await database.execute(sql`truncate table users, entry_lines, entries cascade`);
  for (const [id, email] of [
    [ADA, 'ada@example.com'],
    [GRACE, 'grace@example.com'],
  ]) {
    await database.execute(
      sql`insert into users (id, email, created_at) values (${id}, ${email}, now())`,
    );
  }
  for (const [owner, chart] of [
    [ADA, ADAS_CHART],
    [GRACE, GRACES_CHART],
  ] as const) {
    for (const [id, accountType, name] of chart) {
      await database.execute(
        sql`insert into accounts (id, user_id, account_type, name, position, active_from)
            values (${id}, ${owner}, ${accountType}, ${name}, 0, '2026-01-01')`,
      );
    }
  }
  logged.length = 0;
});

let sequence = 0;

function entry(overrides: Partial<EntryDraft> & {
    readonly owner?: UserId;
    readonly createdAt?: Date;
    readonly enteredAt?: Date;
  } = {}): Entry {
  sequence += 1;
  const {
    owner = ADA,
    createdAt = new Date('2026-09-15T00:30:00.000Z'),
    enteredAt = createdAt,
    ...draft
  } = overrides;
  const drafted: EntryDraft = {
    entryDate: '2026-09-15',
    title: 'Stationers',
    memo: 'Office supplies',
    lines: [
      { account: EXPENSES, side: 'debit', amount: 12500 as Money },
      { account: CASH, side: 'credit', amount: 12500 as Money },
    ],
    ...draft,
  };
  const made = makeEntry(
    owner === GRACE
      ? {
          ...drafted,
          lines: drafted.lines.map((line) => ({ ...line, account: graceAccount(line.account as AccountId) })),
        }
      : drafted,
    {
      id: `01920000-0000-7000-8000-${sequence.toString().padStart(12, '0')}` as EntryId,
      createdAt,
      enteredAt,
    },
    NAMES,
  );
  expect(isOk(made), 'test setup built an entry that breaks a rule').toBe(true);
  return isOk(made) ? made.value : ({} as Entry);
}

function reversalOf(original: Entry): Reversal {
  sequence += 1;
  return makeReversal(original, {
    id: `01920000-0000-7000-8000-${sequence.toString().padStart(12, '0')}` as EntryId,
    createdAt: new Date('2026-10-04T09:00:00.000Z'),
    enteredAt: new Date('2026-10-04T09:00:00.000Z'),
  });
}

async function found(
  userId: UserId = ADA,
  criteria: SearchCriteria = NO_CRITERIA,
): Promise<readonly Entry[]> {
  const result = await repository.search(userId, criteria);
  expect(isOk(result)).toBe(true);
  return isOk(result) ? result.value.entries : [];
}

async function memosFound(criteria: SearchCriteria, userId: UserId = ADA): Promise<string[]> {
  return (await found(userId, criteria)).map((entry) => entry.memo);
}

const SINCE = new Date('2024-10-04T10:00:00.000Z');

async function titledFound(userId: UserId): Promise<readonly string[]> {
  const result = await repository.titledEntries(userId, SINCE);
  expect(isOk(result)).toBe(true);
  return isOk(result) ? result.value.map(({ title }) => title).toSorted() : [];
}

const NOT_IN_CHART = (account: AccountId) =>
  err(domainError('INVALID_INPUT', `Account "${account}" is not in the User's chart of accounts.`));

async function markRemoved(account: AccountId): Promise<void> {
  await database.execute(sql`update accounts set removed_at = now() where id = ${account}`);
}

async function countEntries(): Promise<number> {
  const result = await database.execute<{ count: number }>(
    sql`select count(*)::int as count from entries`,
  );
  return result.rows[0]?.count ?? -1;
}

describe('createPostgresEntryRepository', () => {
  it('answers with an entry as it was saved: day, Title, memo, instant, lines in order, total', async () => {
    const saved = entry({
      lines: [
        { account: CASH, side: 'credit', amount: 5000 as Money },
        { account: EXPENSES, side: 'debit', amount: 12500 as Money },
        { account: CASH, side: 'credit', amount: 7500 as Money },
      ],
      createdAt: new Date('2026-09-15T09:30:00.123+09:00'),
    });

    const result = await repository.save(ADA, saved);

    expect(isOk(result)).toBe(true);
    expect(await found()).toEqual([saved]);
    expect(logged).toEqual([]);
  });

  it('writes Entered at equal to created at for an Entry and for a Reversal', async () => {
    const saved = entry({ createdAt: new Date('2026-09-15T09:30:00.123+09:00') });
    const reversal = reversalOf(saved);
    await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversal);

    const rows = await database.execute<{ same: boolean }>(
      sql`select entered_at = created_at as same from entries order by id`,
    );

    expect(rows.rows).toHaveLength(2);
    expect(rows.rows.every((row) => row.same)).toBe(true);
  });

  it("writes each line's Account", async () => {
    const saved = entry({
      lines: ADAS_CHART.map(([account], index) => ({
        account,
        side: index === 0 ? ('debit' as const) : ('credit' as const),
        amount: (index === 0 ? 400 : 100) as Money,
      })),
    });

    await repository.save(ADA, saved);

    const rows = await database.execute<{ account_id: string }>(
      sql`select account_id from entry_lines where entry_id = ${saved.id} order by line_number`,
    );
    expect(rows.rows).toEqual(ADAS_CHART.map(([accountId]) => ({ account_id: accountId })));
  });

  it("writes each line of an Entry and of its Reversal with the Entry's User", async () => {
    const saved = entry();
    const reversal = reversalOf(saved);
    await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversal);

    const rows = await database.execute<{ user_id: string | null }>(
      sql`select user_id from entry_lines where entry_id in (${saved.id}, ${reversal.id})`,
    );

    expect(rows.rows).toEqual(Array.from({ length: 4 }, () => ({ user_id: ADA })));
  });

  it("refuses a line that names another User's Account", async () => {
    const foreign = graceAccount(CASH);
    const saved = entry({
      lines: [
        { account: EXPENSES, side: 'debit', amount: 100 as Money },
        { account: foreign, side: 'credit', amount: 100 as Money },
      ],
    });

    const result = await repository.save(ADA, saved);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(isErr(result) && result.error.message).toContain(foreign);
    expect(logged).toHaveLength(0);
    expect(await countEntries()).toBe(0);
  });

  it("names the other User's Account when the Entry also names the User's own", async () => {
    const foreign = graceAccount(EXPENSES);
    const saved = entry({
      lines: [
        { account: foreign, side: 'debit', amount: 100 as Money },
        { account: CASH, side: 'credit', amount: 100 as Money },
      ],
    });

    const result = await repository.save(ADA, saved);

    expect(isErr(result) && result.error.message).toContain(foreign);
    expect(isErr(result) && result.error.message).not.toContain(CASH);
    expect(logged).toHaveLength(0);
    expect(await countEntries()).toBe(0);
  });

  it("reads each line with its Account's name as it is now", async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await database.execute(sql`update accounts set name = 'Petty cash' where id = ${CASH}`);

    const [read] = await found();

    expect(read?.lines.map((line) => [line.account, line.accountName])).toEqual([
      [EXPENSES, 'Expenses'],
      [CASH, 'Petty cash'],
    ]);
  });

  it('keeps an amount at the edge of the safe integer range exact', async () => {
    const saved = entry({
      lines: [
        { account: EXPENSES, side: 'debit', amount: Number.MAX_SAFE_INTEGER as Money },
        { account: CASH, side: 'credit', amount: Number.MAX_SAFE_INTEGER as Money },
      ],
    });

    await repository.save(ADA, saved);

    expect((await found())[0]?.total).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('answers with the latest day first, and the latest entered first within a day', async () => {
    const on = (entryDate: string, enteredAt: string, createdAt: string): Entry =>
      entry({ entryDate, enteredAt: new Date(enteredAt), createdAt: new Date(createdAt) });
    const earlyDayLate = on('2026-09-14', '2026-09-17T00:00:00Z', '2026-09-10T00:00:00Z');
    const lateDayEarly = on('2026-09-15', '2026-09-15T00:00:00Z', '2026-09-18T00:00:00Z');
    const lateDayLate = on('2026-09-15', '2026-09-16T00:00:00Z', '2026-09-12T00:00:00Z');
    const future = on('2126-01-01', '2026-09-10T00:00:00Z', '2026-09-19T00:00:00Z');

    for (const saved of [earlyDayLate, lateDayEarly, lateDayLate, future]) {
      await repository.save(ADA, saved);
    }

    expect((await found()).map((entryFound) => entryFound.id)).toEqual([
      future.id,
      lateDayLate.id,
      lateDayEarly.id,
      earlyDayLate.id,
    ]);
  });

  describe('entryLog', () => {
    const entered = (
      enteredAt: string,
      overrides: Partial<EntryDraft> & { readonly owner?: UserId } = {},
    ): Entry =>
      entry({ ...overrides, enteredAt: new Date(enteredAt) });
    const logIds = async (userId: UserId = ADA): Promise<readonly string[]> => {
      const log = await repository.entryLog(userId, { count: 100 });
      expect(isOk(log)).toBe(true);
      return isOk(log) ? log.value.entries.map((logged) => logged.id) : [];
    };
    const window = async (
      options: Parameters<typeof repository.entryLog>[1],
    ): Promise<{ readonly ids: readonly string[]; readonly more: boolean }> => {
      const log = await repository.entryLog(ADA, options);
      expect(isOk(log)).toBe(true);
      return isOk(log)
        ? { ids: log.value.entries.map((logged) => logged.id), more: log.value.more }
        : { ids: [], more: false };
    };

    it('answers with the latest Entered at first, whatever the calendar day', async () => {
      const oldest = entered('2026-09-10T00:00:00Z', { entryDate: '2126-01-01' });
      const newest = entered('2026-09-12T00:00:00Z', { entryDate: '2026-01-01' });
      const middle = entered('2026-09-11T00:00:00Z', { entryDate: '2026-09-30' });
      for (const saved of [oldest, newest, middle]) {
        await repository.save(ADA, saved);
      }

      expect(await logIds()).toEqual([newest.id, middle.id, oldest.id]);
    });

    it('breaks a tie in Entered at by id, descending', async () => {
      const first = entered('2026-09-10T00:00:00Z');
      const second = entered('2026-09-10T00:00:00Z');
      const third = entered('2026-09-10T00:00:00Z');
      for (const saved of [second, first, third]) {
        await repository.save(ADA, saved);
      }

      expect(await logIds()).toEqual([third.id, second.id, first.id]);
    });

    it('leaves out Reversals and the Entries they reverse', async () => {
      const kept = entered('2026-09-10T00:00:00Z');
      const doomed = entered('2026-09-11T00:00:00Z');
      await repository.save(ADA, kept);
      await repository.save(ADA, doomed);
      await repository.saveReversal(ADA, reversalOf(doomed));

      expect(await logIds()).toEqual([kept.id]);
    });

    it("leaves out another User's Entries", async () => {
      const adas = entered('2026-09-10T00:00:00Z');
      const graces = entered('2026-09-11T00:00:00Z', { owner: GRACE });
      await repository.save(ADA, adas);
      await repository.save(GRACE, graces);

      expect(await logIds(ADA)).toEqual([adas.id]);
      expect(await logIds(GRACE)).toEqual([graces.id]);
    });

    it('keeps the replacement of a Correction where the Entry it replaced was', async () => {
      const original = entered('2026-09-10T00:00:00Z');
      const later = entered('2026-09-11T00:00:00Z');
      const replacement = entry({
        memo: 'Corrected',
        createdAt: new Date('2026-09-12T00:00:00Z'),
        enteredAt: original.enteredAt,
      });
      await repository.save(ADA, original);
      await repository.save(ADA, later);
      await repository.saveReversal(ADA, reversalOf(original));
      await repository.save(ADA, replacement);

      expect(await logIds()).toEqual([later.id, replacement.id]);
      const rows = await database.execute<{ same: boolean }>(
        sql`select entered_at = ${original.enteredAt.toISOString()}::timestamptz as same
            from entries where id = ${replacement.id}`,
      );
      expect(rows.rows).toEqual([{ same: true }]);
    });

    it('answers with at most the count and says whether more exist', async () => {
      const saved = [
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-11T00:00:00Z'),
        entered('2026-09-12T00:00:00Z'),
      ];
      for (const entryToSave of saved) {
        await repository.save(ADA, entryToSave);
      }

      expect(await window({ count: 2 })).toEqual({ ids: [saved[2]?.id, saved[1]?.id], more: true });
      expect(await window({ count: 3 })).toEqual({
        ids: [saved[2]?.id, saved[1]?.id, saved[0]?.id],
        more: false,
      });
    });

    it('starts strictly after the cursor and breaks a tie in Entered at by id', async () => {
      const tied = [
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-10T00:00:00Z'),
      ].toSorted((first, second) => first.id.localeCompare(second.id));
      const newer = entered('2026-09-11T00:00:00Z');
      const older = entered('2026-09-09T00:00:00Z');
      for (const entryToSave of [...tied, newer, older]) {
        await repository.save(ADA, entryToSave);
      }
      const middle = tied[1];
      expect(middle).toBeDefined();
      if (middle === undefined) return;

      const next = await window({ after: { enteredAt: middle.enteredAt, id: middle.id }, count: 10 });

      expect(next).toEqual({ ids: [tied[0]?.id, older.id], more: false });
    });

    it('starts after a cursor whose own Entry has since been reversed', async () => {
      const kept = entered('2026-09-10T00:00:00Z');
      const doomed = entered('2026-09-11T00:00:00Z');
      await repository.save(ADA, kept);
      await repository.save(ADA, doomed);
      await repository.saveReversal(ADA, reversalOf(doomed));

      const next = await window({ after: { enteredAt: doomed.enteredAt, id: doomed.id }, count: 10 });

      expect(next.ids).toEqual([kept.id]);
    });

    it('reads from the newest down to and including the through cursor, breaking a tie by id', async () => {
      const tied = [
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-10T00:00:00Z'),
      ].toSorted((first, second) => first.id.localeCompare(second.id));
      const newer = entered('2026-09-11T00:00:00Z');
      const older = entered('2026-09-09T00:00:00Z');
      for (const entryToSave of [...tied, newer, older]) {
        await repository.save(ADA, entryToSave);
      }
      const middle = tied[1];
      expect(middle).toBeDefined();
      if (middle === undefined) return;

      const read = await window({ through: { enteredAt: middle.enteredAt, id: middle.id }, count: 10 });

      expect(read).toEqual({ ids: [newer.id, tied[2]?.id, middle.id], more: true });
    });

    it('says nothing more exists when the through cursor is the oldest Entry', async () => {
      const newer = entered('2026-09-11T00:00:00Z');
      const older = entered('2026-09-09T00:00:00Z');
      await repository.save(ADA, newer);
      await repository.save(ADA, older);

      const read = await window({ through: { enteredAt: older.enteredAt, id: older.id }, count: 10 });

      expect(read).toEqual({ ids: [newer.id, older.id], more: false });
    });

    it('stops a through read at the count and says more exist', async () => {
      const entries = [
        entered('2026-09-09T00:00:00Z'),
        entered('2026-09-10T00:00:00Z'),
        entered('2026-09-11T00:00:00Z'),
      ];
      for (const entryToSave of entries) {
        await repository.save(ADA, entryToSave);
      }
      const oldest = entries[0];
      expect(oldest).toBeDefined();
      if (oldest === undefined) return;

      const read = await window({ through: { enteredAt: oldest.enteredAt, id: oldest.id }, count: 2 });

      expect(read).toEqual({ ids: [entries[2]?.id, entries[1]?.id], more: true });
    });

    it('reads through a cursor whose own Entry has since been reversed and leaves that Entry out', async () => {
      const kept = entered('2026-09-10T00:00:00Z');
      const doomed = entered('2026-09-11T00:00:00Z');
      const newest = entered('2026-09-12T00:00:00Z');
      for (const entryToSave of [kept, doomed, newest]) {
        await repository.save(ADA, entryToSave);
      }
      await repository.saveReversal(ADA, reversalOf(doomed));

      const read = await window({ through: { enteredAt: doomed.enteredAt, id: doomed.id }, count: 10 });

      expect(read).toEqual({ ids: [newest.id], more: true });
    });

    it('never returns a Reversal or a reversed Entry in a window', async () => {
      const first = entered('2026-09-10T00:00:00Z');
      const doomed = entered('2026-09-11T00:00:00Z');
      const last = entered('2026-09-12T00:00:00Z');
      for (const entryToSave of [first, doomed, last]) {
        await repository.save(ADA, entryToSave);
      }
      await repository.saveReversal(ADA, reversalOf(doomed));

      expect(await window({ count: 2 })).toEqual({ ids: [last.id, first.id], more: false });
    });

    it('does not change the order of search', async () => {
      const backdatedLate = entry({
        entryDate: '2026-09-01',
        enteredAt: new Date('2026-09-20T00:00:00Z'),
      });
      const recentEarly = entry({
        entryDate: '2026-09-15',
        enteredAt: new Date('2026-09-10T00:00:00Z'),
      });
      await repository.save(ADA, backdatedLate);
      await repository.save(ADA, recentEarly);

      expect(await logIds()).toEqual([backdatedLate.id, recentEarly.id]);
      expect((await found()).map((searched) => searched.id)).toEqual([
        recentEarly.id,
        backdatedLate.id,
      ]);
    });
  });

  describe('search with a limit', () => {
    const limited = async (
      limit: number,
      criteria: SearchCriteria = NO_CRITERIA,
      userId: UserId = ADA,
    ): Promise<readonly Entry[]> => {
      const result = await repository.search(userId, criteria, { count: limit });
      expect(isOk(result)).toBe(true);
      return isOk(result) ? result.value.entries : [];
    };

    it('answers the latest Entries up to the limit, in the order of an unlimited search', async () => {
      const days = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'];
      for (const entryDate of days) {
        await repository.save(ADA, entry({ entryDate }));
      }

      const everything = await found();
      const two = await limited(2);

      expect(two.map((read) => read.id)).toEqual(everything.slice(0, 2).map((read) => read.id));
      expect(two.map((read) => read.entryDate)).toEqual(['2026-09-04', '2026-09-03']);
    });

    it('breaks ties on the same day by Entered at and then id, latest first', async () => {
      const early = entry({
        enteredAt: new Date('2026-09-15T01:00:00Z'),
        createdAt: new Date('2026-09-15T05:00:00Z'),
      });
      const late = entry({
        enteredAt: new Date('2026-09-15T02:00:00Z'),
        createdAt: new Date('2026-09-15T03:00:00Z'),
      });
      const sameInstant = entry({
        enteredAt: new Date('2026-09-15T02:00:00Z'),
        createdAt: new Date('2026-09-15T04:00:00Z'),
      });
      for (const saved of [early, late, sameInstant]) {
        await repository.save(ADA, saved);
      }

      expect((await limited(3)).map((read) => read.id)).toEqual([sameInstant.id, late.id, early.id]);
      expect((await limited(2)).map((read) => read.id)).toEqual([sameInstant.id, late.id]);
    });

    it('keeps an edited Entry in its place among the same day, whatever its created time', async () => {
      const earlier = entry({ enteredAt: new Date('2026-09-15T01:00:00Z'), createdAt: new Date('2026-09-15T01:00:00Z') });
      const later = entry({ enteredAt: new Date('2026-09-15T02:00:00Z'), createdAt: new Date('2026-09-15T02:00:00Z') });
      const replacement = entry({
        memo: 'Corrected',
        enteredAt: earlier.enteredAt,
        createdAt: new Date('2026-09-15T09:00:00Z'),
      });
      await repository.save(ADA, earlier);
      await repository.save(ADA, later);
      await repository.saveReversal(ADA, reversalOf(earlier));
      await repository.save(ADA, replacement);

      expect((await limited(5)).map((read) => read.id)).toEqual([later.id, replacement.id]);
    });

    it('lands an Entry moved to another day by its Entered at among that day', async () => {
      const resident = entry({ entryDate: '2026-09-16', enteredAt: new Date('2026-09-16T05:00:00Z'), createdAt: new Date('2026-09-16T05:00:00Z') });
      const moved = entry({
        entryDate: '2026-09-16',
        enteredAt: new Date('2026-09-15T01:00:00Z'),
        createdAt: new Date('2026-09-17T00:00:00Z'),
      });
      await repository.save(ADA, resident);
      await repository.save(ADA, moved);

      expect((await limited(5)).map((read) => read.id)).toEqual([resident.id, moved.id]);
    });

    it('cuts the limit at the Entries the Entered-at order puts last', async () => {
      const first = entry({ enteredAt: new Date('2026-09-15T03:00:00Z'), createdAt: new Date('2026-09-15T01:00:00Z') });
      const second = entry({ enteredAt: new Date('2026-09-15T02:00:00Z'), createdAt: new Date('2026-09-15T02:00:00Z') });
      const third = entry({ enteredAt: new Date('2026-09-15T01:00:00Z'), createdAt: new Date('2026-09-15T03:00:00Z') });
      for (const saved of [third, first, second]) {
        await repository.save(ADA, saved);
      }

      expect((await limited(2)).map((read) => read.id)).toEqual([first.id, second.id]);
    });

    it('applies the User scope before the limit', async () => {
      await repository.save(ADA, entry({ entryDate: '2026-09-01' }));
      await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-09-30' }));

      expect((await limited(1)).map((read) => read.entryDate)).toEqual(['2026-09-01']);
    });

    it('leaves out a Reversal and the Entry it reverses before the limit', async () => {
      const kept = entry({ entryDate: '2026-09-01' });
      const doomed = entry({ entryDate: '2026-09-02' });
      await repository.save(ADA, kept);
      await repository.save(ADA, doomed);
      await repository.saveReversal(ADA, reversalOf(doomed));

      expect((await limited(1)).map((read) => read.id)).toEqual([kept.id]);
    });

    it('applies every Search criterion before the limit', async () => {
      const wanted = entry({ entryDate: '2026-09-10', title: 'Rent', memo: 'September rent' });
      await repository.save(ADA, wanted);
      for (const entryDate of ['2026-09-11', '2026-09-12', '2026-09-13']) {
        await repository.save(ADA, entry({ entryDate }));
      }

      expect((await limited(1, { memo: 'rent' })).map((read) => read.id)).toEqual([wanted.id]);
      expect((await limited(1, { title: 'RENT' })).map((read) => read.id)).toEqual([wanted.id]);
      expect((await limited(1, { to: '2026-09-10' })).map((read) => read.id)).toEqual([wanted.id]);
      expect((await limited(1, { from: '2026-09-10', to: '2026-09-10' })).map((read) => read.id)).toEqual([
        wanted.id,
      ]);
    });

    it('applies the Account criterion before the limit', async () => {
      const onPayable = entry({
        entryDate: '2026-09-01',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 700 as Money },
          { account: PAYABLE, side: 'credit', amount: 700 as Money },
        ],
      });
      await repository.save(ADA, onPayable);
      await repository.save(ADA, entry({ entryDate: '2026-09-02' }));

      expect((await limited(1, { account: PAYABLE })).map((read) => read.id)).toEqual([onPayable.id]);
    });

    it('returns each Entry whole with every one of its lines', async () => {
      const split = entry({
        entryDate: '2026-09-05',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 300 as Money },
          { account: PAYABLE, side: 'debit', amount: 200 as Money },
          { account: CASH, side: 'credit', amount: 500 as Money },
        ],
      });
      await repository.save(ADA, split);
      await repository.save(ADA, entry({ entryDate: '2026-09-01' }));

      const [read, ...rest] = await limited(1);

      expect(rest).toEqual([]);
      expect(read).toEqual(split);
    });

    it('answers every match when fewer than the limit match', async () => {
      await repository.save(ADA, entry({ entryDate: '2026-09-01' }));
      await repository.save(ADA, entry({ entryDate: '2026-09-02' }));

      expect(await limited(5)).toHaveLength(2);
    });
  });

  describe('search by cursor', () => {
    const cursorOf = (read: Entry) => ({
      entryDate: read.entryDate,
      enteredAt: read.enteredAt,
      id: read.id,
    });
    const searched = async (
      window: Parameters<typeof repository.search>[2],
      criteria: SearchCriteria = NO_CRITERIA,
      userId: UserId = ADA,
    ): Promise<{ readonly ids: readonly string[]; readonly more: boolean }> => {
      const result = await repository.search(userId, criteria, window);
      expect(isOk(result)).toBe(true);
      return isOk(result)
        ? { ids: result.value.entries.map((read) => read.id), more: result.value.more }
        : { ids: [], more: false };
    };
    const newestFirst = async (): Promise<readonly Entry[]> => found();

    it('continues across Entries sharing a calendar day and an entered time by id, repeating and skipping none', async () => {
      const tied = [1, 2, 3, 4, 5].map((index) =>
        entry({
          enteredAt: new Date('2026-09-15T02:00:00Z'),
          createdAt: new Date(Date.UTC(2026, 8, 15, 12 - index)),
        }),
      );
      const later = entry({ entryDate: '2026-09-16' });
      const earlier = entry({ entryDate: '2026-09-14' });
      for (const saved of [...tied, later, earlier]) {
        await repository.save(ADA, saved);
      }
      const everything = await newestFirst();

      const first = await searched({ count: 3 });
      const second = await searched({ after: cursorOf(everything[2] as Entry), count: 3 });
      const third = await searched({ after: cursorOf(everything[5] as Entry), count: 3 });

      expect(first.ids).toEqual(everything.slice(0, 3).map((read) => read.id));
      expect(second.ids).toEqual(everything.slice(3, 6).map((read) => read.id));
      expect(third.ids).toEqual(everything.slice(6).map((read) => read.id));
      expect(everything).toHaveLength(7);
      expect([first.more, second.more, third.more]).toEqual([true, true, false]);
    });

    it('answers more by reading beyond the count: below, at and above the asked count', async () => {
      for (const entryDate of ['2026-09-01', '2026-09-02', '2026-09-03']) {
        await repository.save(ADA, entry({ entryDate }));
      }

      expect((await searched({ count: 4 })).more).toBe(false);
      expect((await searched({ count: 3 })).more).toBe(false);
      expect((await searched({ count: 2 })).more).toBe(true);
      expect((await searched({ count: 2 })).ids).toHaveLength(2);
      expect((await searched(undefined)).more).toBe(false);
    });

    it('reads from the newest down to and including the through cursor, then says whether more follow', async () => {
      const tied = [1, 2, 3].map((index) =>
        entry({
          enteredAt: new Date('2026-09-15T02:00:00Z'),
          createdAt: new Date(Date.UTC(2026, 8, 15, 12 - index)),
        }),
      );
      const older = entry({ entryDate: '2026-09-14' });
      for (const saved of [...tied, older]) {
        await repository.save(ADA, saved);
      }
      const everything = await newestFirst();

      const throughMiddle = await searched({ through: cursorOf(everything[1] as Entry), count: 10 });
      const throughOldest = await searched({ through: cursorOf(everything[3] as Entry), count: 10 });

      expect(throughMiddle).toEqual({
        ids: everything.slice(0, 2).map((read) => read.id),
        more: true,
      });
      expect(throughOldest).toEqual({ ids: everything.map((read) => read.id), more: false });
    });

    it('continues from a cursor whose own Entry has since been reversed', async () => {
      const kept = entry({ entryDate: '2026-09-10' });
      const doomed = entry({ entryDate: '2026-09-11' });
      await repository.save(ADA, kept);
      await repository.save(ADA, doomed);
      await repository.saveReversal(ADA, reversalOf(doomed));

      const next = await searched({ after: cursorOf(doomed), count: 10 });

      expect(next.ids).toEqual([kept.id]);
    });

    it('narrows every page by the Search criteria', async () => {
      const rent = [1, 2, 3].map((day) =>
        entry({ entryDate: `2026-09-0${String(day)}`, title: 'Rent', memo: 'September rent' }),
      );
      for (const saved of rent) {
        await repository.save(ADA, saved);
      }
      for (const entryDate of ['2026-09-04', '2026-09-05']) {
        await repository.save(ADA, entry({ entryDate }));
      }

      const first = await searched({ count: 2 }, { memo: 'rent' });
      const second = await searched(
        { after: cursorOf(rent[1] as Entry), count: 2 },
        { memo: 'rent' },
      );

      expect(first).toEqual({ ids: [rent[2]?.id, rent[1]?.id], more: true });
      expect(second).toEqual({ ids: [rent[0]?.id], more: false });
    });

    it("never reads another User's Entries with a cursor", async () => {
      const adas = entry({ entryDate: '2026-09-01' });
      const graces = entry({ owner: GRACE, entryDate: '2026-09-02' });
      const gracesOlder = entry({ owner: GRACE, entryDate: '2026-08-01' });
      await repository.save(ADA, adas);
      for (const saved of [graces, gracesOlder]) {
        await repository.save(GRACE, saved);
      }

      const after = await searched({ after: cursorOf(graces), count: 10 }, NO_CRITERIA, ADA);
      const through = await searched({ through: cursorOf(graces), count: 10 }, NO_CRITERIA, ADA);

      expect(after).toEqual({ ids: [adas.id], more: false });
      expect(through).toEqual({ ids: [], more: true });
    });
  });

  describe('cross-User references', () => {
    const GRACES_CASH = graceAccount(CASH);
    const ADAS_ENTRY = '01920000-0000-7000-8000-0000000e0001' as EntryId;
    const GRACES_ENTRY = '01920000-0000-7000-8000-0000000e0002' as EntryId;

    beforeEach(async () => {
      for (const [id, userId] of [
        [ADAS_ENTRY, ADA],
        [GRACES_ENTRY, GRACE],
      ] as const) {
        await database.execute(
          sql`insert into entries (id, entry_date, memo, created_at, user_id)
              values (${id}, '2026-09-15', 'Seed', now(), ${userId})`,
        );
      }
    });

    it("refuses an Entry line naming another User's Account", async () => {
      const refused = database.execute(
        sql`insert into entry_lines (entry_id, line_number, account_id, side, amount, user_id)
            values (${ADAS_ENTRY}, 1, ${GRACES_CASH}, 'debit', 100, ${ADA})`,
      );

      await expect(refused).rejects.toMatchObject({
        cause: { code: '23503' },
      });
    });

    it("refuses an Entry line whose User differs from its Entry's", async () => {
      const refused = database.execute(
        sql`insert into entry_lines (entry_id, line_number, account_id, side, amount, user_id)
            values (${GRACES_ENTRY}, 1, ${CASH}, 'debit', 100, ${ADA})`,
      );

      await expect(refused).rejects.toMatchObject({
        cause: { code: '23503' },
      });
    });

    it("refuses an Entry reversing another User's Entry", async () => {
      const refused = database.execute(
        sql`insert into entries (id, entry_date, memo, created_at, user_id, reverses_entry_id)
            values (${'01920000-0000-7000-8000-0000000e0003'}, '2026-09-15', 'Reversal', now(), ${ADA}, ${GRACES_ENTRY})`,
      );

      await expect(refused).rejects.toMatchObject({
        cause: { code: '23503' },
      });
    });

    it('refuses an Entry line written with no User', async () => {
      const refused = database.execute(
        sql`insert into entry_lines (entry_id, line_number, account_id, side, amount)
            values (${ADAS_ENTRY}, 1, ${CASH}, 'debit', 100)`,
      );

      await expect(refused).rejects.toMatchObject({
        cause: { code: '23502' },
      });
    });

    it('removes the lines of a deleted Entry', async () => {
      await database.execute(
        sql`insert into entry_lines (entry_id, line_number, account_id, side, amount, user_id)
            values (${ADAS_ENTRY}, 1, ${CASH}, 'debit', 100, ${ADA})`,
      );
      await database.execute(sql`delete from entries where id = ${ADAS_ENTRY}`);

      const result = await database.execute<{ count: number }>(
        sql`select count(*)::int as count from entry_lines`,
      );
      expect(result.rows[0]?.count).toBe(0);
    });

    it('removes the lines of a deleted User', async () => {
      await database.execute(
        sql`insert into entry_lines (entry_id, line_number, account_id, side, amount, user_id)
            values (${ADAS_ENTRY}, 1, ${CASH}, 'debit', 100, ${ADA})`,
      );
      await database.execute(sql`delete from users where id = ${ADA}`);

      const result = await database.execute<{ count: number }>(
        sql`select count(*)::int as count from entry_lines`,
      );
      expect(result.rows[0]?.count).toBe(0);
    });
  });

  it('answers with nothing when nothing was saved', async () => {
    expect(await found()).toEqual([]);
  });

  it('writes nothing when the database refuses one of the lines (ADR-0011)', async () => {
    const valid = entry();
    const refused: Entry = {
      ...valid,
      lines: valid.lines.map((line, index) =>
        index === 1 ? { ...line, amount: Number.NaN as Money } : line,
      ),
    };

    const result = await repository.save(ADA, refused);

    expect(isErr(result)).toBe(true);
    if (!isErr(result)) return;
    expect(result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await countEntries()).toBe(0);
    expect(logged).toEqual([
      {
        event: 'entries.save_failed',
        entryId: valid.id,
        error: expect.objectContaining({ code: '22P02' }) as unknown,
      },
    ]);
  });

  it('refuses a second entry with the same id and keeps the first', async () => {
    const saved = entry();
    await repository.save(ADA, saved);

    const result = await repository.save(ADA, { ...saved, memo: 'Overwritten' });

    expect(isErr(result)).toBe(true);
    expect(await found()).toEqual([saved]);
    expect(logged).toEqual([
      {
        event: 'entries.save_failed',
        entryId: saved.id,
        error: expect.objectContaining({ code: '23505' }) as unknown,
      },
    ]);
    expect(JSON.stringify(logged)).not.toContain('Overwritten');
  });

  it('reports a stored entry that breaks a rule rather than answering with it', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set amount = 12000 where entry_id = ${saved.id} and line_number = 2`,
    );

    const result = await repository.search(ADA, NO_CRITERIA);

    expect(isErr(result)).toBe(true);
    if (!isErr(result)) return;
    expect(result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(result.error.message).toContain(saved.id);
    expect(logged).toEqual([
      {
        event: 'entries.stored_entry_invalid',
        entryId: saved.id,
        reason: expect.stringContaining('differ') as unknown,
      },
    ]);
  });

  it('reports a stored line with a side that is not debit or credit', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.search(ADA, NO_CRITERIA);

    expect(isErr(result)).toBe(true);
    if (!isErr(result)) return;
    expect(result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(result.error.message).toContain(saved.id);
  });

  it('reports an unreachable database as a result on both paths, never by throwing', async () => {
    const saved = await dead.save(ADA, entry());
    const read = await dead.search(ADA, NO_CRITERIA);

    expect(isErr(saved) && saved.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual([
      'entries.save_failed',
      'entries.search_failed',
    ]);
    expect(logged.map((fields) => fields['error'])).toEqual([
      expect.objectContaining({ code: 'ECONNREFUSED' }),
      expect.objectContaining({ code: 'ECONNREFUSED' }),
    ]);
  });

  it("answers with one User's entries to nobody else (ADR-0021)", async () => {
    const adas = entry({ memo: 'Ada' });
    const graces = entry({ owner: GRACE, memo: 'Grace' });

    await repository.save(ADA, adas);
    await repository.save(GRACE, graces);

    expect(await found(ADA)).toEqual([adas]);
    expect(await found(GRACE)).toEqual([graces]);
  });

  it('answers with nothing for a User who has written nothing, whatever others have', async () => {
    await repository.save(GRACE, entry({ owner: GRACE }));

    expect(await found(ADA)).toEqual([]);
  });

  it('narrows to a day range, and includes an entry posted on either end', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-31', memo: 'The day before' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', memo: 'The first day' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'In between' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-30', memo: 'The last day' }));
    await repository.save(ADA, entry({ entryDate: '2026-07-01', memo: 'The day after' }));

    expect(await memosFound({ from: '2026-06-01', to: '2026-06-30' })).toEqual([
      'The last day',
      'In between',
      'The first day',
    ]);
  });

  it('narrows by the first day alone, and by the last day alone', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-31', memo: 'May' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', memo: 'June' }));

    expect(await memosFound({ from: '2026-06-01' })).toEqual(['June']);
    expect(await memosFound({ to: '2026-05-31' })).toEqual(['May']);
  });

  it('answers with the one entry a range of a single day holds', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-14', memo: 'The eve' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'The day' }));
    await repository.save(ADA, entry({ entryDate: '2026-06-16', memo: 'The morrow' }));

    expect(await memosFound({ from: '2026-06-15', to: '2026-06-15' })).toEqual(['The day']);
  });

  it('answers with nothing, rather than everything, for a range nothing falls in', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15' }));

    expect(await memosFound({ from: '2026-01-01', to: '2026-01-31' })).toEqual([]);
  });

  it('brings back the lines of the entries in the range, and of no others', async () => {
    const inside = entry({
      entryDate: '2026-06-15',
      memo: 'Inside',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 300 as Money },
        { account: CASH, side: 'credit', amount: 300 as Money },
      ],
    });
    await repository.save(ADA, inside);
    await repository.save(ADA, entry({ entryDate: '2026-07-15', memo: 'Outside' }));

    expect(await found(ADA, { from: '2026-06-01', to: '2026-06-30' })).toEqual([inside]);
  });

  it('answers with an entry whose debit line names the Account, and with one whose credit line does', async () => {
    await repository.save(
      ADA,
      entry({
        entryDate: '2026-06-10',
        memo: 'Cash in',
        lines: [
          { account: CASH, side: 'debit', amount: 300 as Money },
          { account: SALES, side: 'credit', amount: 300 as Money },
        ],
      }),
    );
    await repository.save(
      ADA,
      entry({
        entryDate: '2026-06-11',
        memo: 'Cash out',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 300 as Money },
          { account: CASH, side: 'credit', amount: 300 as Money },
        ],
      }),
    );
    await repository.save(
      ADA,
      entry({
        entryDate: '2026-06-12',
        memo: 'No cash',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 300 as Money },
          { account: PAYABLE, side: 'credit', amount: 300 as Money },
        ],
      }),
    );

    expect(await memosFound({ account: CASH })).toEqual(['Cash out', 'Cash in']);
  });

  it('answers with the whole entry, though one of its lines named the Account', async () => {
    const posting = entry({
      memo: 'Rent',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 700 as Money },
        { account: CASH, side: 'credit', amount: 400 as Money },
        { account: PAYABLE, side: 'credit', amount: 300 as Money },
      ],
    });
    await repository.save(ADA, posting);

    expect(await found(ADA, { account: CASH })).toEqual([posting]);
  });

  it('answers with nothing for an Account nothing in the books touches', async () => {
    await repository.save(ADA, entry());

    expect(await memosFound({ account: CAPITAL })).toEqual([]);
  });

  it('narrows by the Account and the day range together, with `and`', async () => {
    const onCash = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: CASH, side: 'credit', amount: 300 as Money },
    ] as const;
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'June, cash', lines: onCash }));
    await repository.save(ADA, entry({ entryDate: '2026-07-15', memo: 'July, cash', lines: onCash }));
    await repository.save(
      ADA,
      entry({
        entryDate: '2026-06-16',
        memo: 'June, on account',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 300 as Money },
          { account: PAYABLE, side: 'credit', amount: 300 as Money },
        ],
      }),
    );

    expect(
      await memosFound({ from: '2026-06-01', to: '2026-06-30', account: CASH }),
    ).toEqual(['June, cash']);
  });

  it("keeps an Account search inside one User's books (ADR-0021)", async () => {
    const onCash = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: CASH, side: 'credit', amount: 300 as Money },
    ] as const;
    await repository.save(ADA, entry({ memo: 'Ada', lines: onCash }));
    await repository.save(GRACE, entry({ owner: GRACE, memo: 'Grace', lines: onCash }));

    expect(await memosFound({ account: CASH }, ADA)).toEqual(['Ada']);
    expect(await memosFound({ account: graceAccount(CASH) }, GRACE)).toEqual(['Grace']);
  });

  it('keeps a range inside one User\'s books (ADR-0021)', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'Ada' }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-06-15', memo: 'Grace' }));

    const range = { from: '2026-06-01', to: '2026-06-30' };

    expect(await memosFound(range, ADA)).toEqual(['Ada']);
    expect(await memosFound(range, GRACE)).toEqual(['Grace']);
  });

  it('narrows to the entries whose memo contains the term, whatever the case of either', async () => {
    await repository.save(ADA, entry({ memo: 'Coffee beans' }));
    await repository.save(ADA, entry({ memo: 'COFFEE machine' }));
    await repository.save(ADA, entry({ memo: 'Rail fare' }));

    expect((await memosFound({ memo: 'coffee' })).toSorted()).toEqual([
      'COFFEE machine',
      'Coffee beans',
    ]);
    expect((await memosFound({ memo: 'COFFEE' })).toSorted()).toEqual([
      'COFFEE machine',
      'Coffee beans',
    ]);
  });

  it('matches a term anywhere in the memo, not only where it starts', async () => {
    await repository.save(ADA, entry({ memo: 'Quarterly rent, June' }));

    expect(await memosFound({ memo: 'rent' })).toEqual(['Quarterly rent, June']);
  });

  it('matches a percent sign in a term literally, rather than as everything', async () => {
    await repository.save(ADA, entry({ memo: '10% deposit' }));
    await repository.save(ADA, entry({ memo: 'Rail fare' }));

    expect(await memosFound({ memo: '10%' })).toEqual(['10% deposit']);
    expect(await memosFound({ memo: '%' })).toEqual(['10% deposit']);
  });

  it('matches an underscore in a term literally, rather than as any character', async () => {
    await repository.save(ADA, entry({ memo: 'Invoice no_42' }));
    await repository.save(ADA, entry({ memo: 'Invoice no 43' }));

    expect(await memosFound({ memo: 'no_4' })).toEqual(['Invoice no_42']);
  });

  it('matches the escape character in a term literally, rather than escaping with it', async () => {
    await repository.save(ADA, entry({ memo: String.raw`Path C:\temp` }));
    await repository.save(ADA, entry({ memo: 'Path C:temp' }));

    expect(await memosFound({ memo: String.raw`C:\temp` })).toEqual([String.raw`Path C:\temp`]);
    expect(await memosFound({ memo: '\\' })).toEqual([String.raw`Path C:\temp`]);
  });

  it('stores an Entry with no memo as the empty string, and reads it back so', async () => {
    const memoLess = entry({ memo: '' });

    expect(await repository.save(ADA, memoLess)).toEqual(ok(undefined));

    expect(await found()).toEqual([memoLess]);
  });

  it('stores a Title as typed, its case kept, and an Entry with no Title as the empty string', async () => {
    const titled = entry({ title: 'sTarBucks', createdAt: new Date('2026-09-15T01:00:00.000Z') });
    const untitled = entry({ title: '' });
    await repository.save(ADA, titled);
    await repository.save(ADA, untitled);

    expect(await found()).toEqual([titled, untitled]);
    const rows = await database.execute<{ title: string }>(
      sql`select title from entries order by created_at desc`,
    );
    expect(rows.rows).toEqual([{ title: 'sTarBucks' }, { title: '' }]);
  });

  it('matches no memo term against an Entry with no memo', async () => {
    await repository.save(ADA, entry({ memo: '' }));
    await repository.save(ADA, entry({ memo: 'Rail fare' }));

    expect(await memosFound({ memo: 'a' })).toEqual(['Rail fare']);
    expect(await memosFound({ memo: '%' })).toEqual([]);
  });

  it('answers with nothing for a term no memo of the User contains', async () => {
    await repository.save(ADA, entry({ memo: 'Rail fare' }));

    expect(await memosFound({ memo: 'coffee' })).toEqual([]);
  });

  it('narrows by the memo, the Account and the day range together, with `and`', async () => {
    const onCash = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: CASH, side: 'credit', amount: 300 as Money },
    ] as const;
    const onAccount = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: PAYABLE, side: 'credit', amount: 300 as Money },
    ] as const;
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'Rent June', lines: onCash }));
    await repository.save(ADA, entry({ entryDate: '2026-07-15', memo: 'Rent July', lines: onCash }));
    await repository.save(
      ADA,
      entry({ entryDate: '2026-06-15', memo: 'Rent June on account', lines: onAccount }),
    );
    await repository.save(ADA, entry({ entryDate: '2026-06-15', memo: 'Fuel June', lines: onCash }));

    expect(
      await memosFound({ from: '2026-06-01', to: '2026-06-30', account: CASH, memo: 'rent' }),
    ).toEqual(['Rent June']);
  });

  it("keeps a memo search inside one User's books (ADR-0021)", async () => {
    await repository.save(ADA, entry({ memo: 'Coffee, Ada' }));
    await repository.save(GRACE, entry({ owner: GRACE, memo: 'Coffee, Grace' }));

    expect(await memosFound({ memo: 'coffee' }, ADA)).toEqual(['Coffee, Ada']);
    expect(await memosFound({ memo: 'coffee' }, GRACE)).toEqual(['Coffee, Grace']);
  });

  it('brings back the lines of the entries the memo matched, and of no others', async () => {
    const matching = entry({
      memo: 'Coffee beans',
      lines: [
        { account: EXPENSES, side: 'debit', amount: 300 as Money },
        { account: CASH, side: 'credit', amount: 300 as Money },
      ],
    });
    await repository.save(ADA, matching);
    await repository.save(ADA, entry({ memo: 'Rail fare' }));

    expect(await found(ADA, { memo: 'coffee' })).toEqual([matching]);
  });

  it('narrows to the Entries whose Title is the Title criterion, whatever the case of either', async () => {
    await repository.save(ADA, entry({ title: 'Starbucks', memo: 'Latte' }));
    await repository.save(ADA, entry({ title: 'STARBUCKS', memo: 'Beans' }));
    await repository.save(ADA, entry({ title: 'Starbucks Reserve', memo: 'Reserve roast' }));
    await repository.save(ADA, entry({ title: 'My Starbucks', memo: 'Mug' }));
    await repository.save(ADA, entry({ title: '', memo: 'Starbucks' }));

    expect((await memosFound({ title: 'starbucks' })).toSorted()).toEqual(['Beans', 'Latte']);
    expect((await memosFound({ title: 'sTARBUCKS' })).toSorted()).toEqual(['Beans', 'Latte']);
  });

  it('matches a percent sign and an underscore in a Title criterion literally', async () => {
    await repository.save(ADA, entry({ title: '100% juice', memo: 'Percent' }));
    await repository.save(ADA, entry({ title: '1000 juice', memo: 'Digit' }));
    await repository.save(ADA, entry({ title: 'a_b', memo: 'Underscore' }));
    await repository.save(ADA, entry({ title: 'axb', memo: 'Letter' }));
    await repository.save(ADA, entry({ title: String.raw`a\b`, memo: 'Backslash' }));

    expect(await memosFound({ title: '100% juice' })).toEqual(['Percent']);
    expect(await memosFound({ title: '%' })).toEqual([]);
    expect(await memosFound({ title: 'a_b' })).toEqual(['Underscore']);
    expect(await memosFound({ title: String.raw`a\b` })).toEqual(['Backslash']);
  });

  it('never matches the memo term against a Title, nor the Title criterion against a memo', async () => {
    await repository.save(ADA, entry({ title: 'Birthday gift', memo: 'Card' }));
    await repository.save(ADA, entry({ title: 'Card', memo: 'Birthday gift' }));

    expect(await memosFound({ memo: 'birthday' })).toEqual(['Birthday gift']);
    expect(await memosFound({ title: 'birthday gift' })).toEqual(['Card']);
  });

  it('narrows by the Title, the memo, the Account and the day range together, with `and`', async () => {
    const onCash = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: CASH, side: 'credit', amount: 300 as Money },
    ] as const;
    const onAccount = [
      { account: EXPENSES, side: 'debit', amount: 300 as Money },
      { account: PAYABLE, side: 'credit', amount: 300 as Money },
    ] as const;
    const june = { entryDate: '2026-06-15', title: 'Rent' } as const;
    await repository.save(ADA, entry({ ...june, memo: 'June', lines: onCash }));
    await repository.save(ADA, entry({ ...june, entryDate: '2026-07-15', memo: 'June late', lines: onCash }));
    await repository.save(ADA, entry({ ...june, memo: 'June on account', lines: onAccount }));
    await repository.save(ADA, entry({ ...june, memo: 'Deposit', lines: onCash }));
    await repository.save(ADA, entry({ ...june, title: 'Fuel', memo: 'June fuel', lines: onCash }));

    expect(
      await memosFound({ from: '2026-06-01', to: '2026-06-30', account: CASH, title: 'rent', memo: 'june' }),
    ).toEqual(['June']);
  });

  it("keeps a Title search inside one User's books, and leaves out a reversed Entry (ADR-0021)", async () => {
    const reversed = entry({ title: 'Coffee', memo: 'Reversed' });
    await repository.save(ADA, reversed);
    await repository.saveReversal(ADA, reversalOf(reversed));
    await repository.save(ADA, entry({ title: 'Coffee', memo: 'Ada' }));
    await repository.save(GRACE, entry({ owner: GRACE, title: 'Coffee', memo: 'Grace' }));

    expect(await memosFound({ title: 'coffee' }, ADA)).toEqual(['Ada']);
    expect(await memosFound({ title: 'coffee' }, GRACE)).toEqual(['Grace']);
  });

  it('cannot hold an entry with no User (ADR-0021)', async () => {
    const refused = database.execute(
      sql`insert into entries (id, entry_date, memo, created_at) values ('01920000-0000-7000-8000-0000000000ff', '2026-09-15', 'Ownerless', now())`,
    );

    await expect(refused).rejects.toMatchObject({ cause: { code: '23502' } });
  });
  it('reads one Entry by id for its User, with its lines, and says it is not reversed', async () => {
    const saved = entry({
      lines: [
        { account: CASH, side: 'credit', amount: 5000 as Money },
        { account: EXPENSES, side: 'debit', amount: 12500 as Money },
        { account: CASH, side: 'credit', amount: 7500 as Money },
      ],
    });
    await repository.save(ADA, saved);
    await repository.save(ADA, entry({ memo: 'Another' }));

    expect(await repository.find(ADA, saved.id)).toEqual({
      ok: true,
      value: { entry: saved, reversed: false },
    });
  });

  it('answers not found for an id no Entry has, for another User\'s Entry and for a Reversal', async () => {
    const graces = entry({ owner: GRACE });
    await repository.save(GRACE, graces);
    const adas = entry();
    await repository.save(ADA, adas);
    const reversal = reversalOf(adas);
    await repository.saveReversal(ADA, reversal);

    for (const id of [entry().id, graces.id, reversal.id]) {
      const result = await repository.find(ADA, id);
      expect(isErr(result) && result.error.code).toBe('NOT_FOUND');
    }
  });

  it('reads an Entry with a Reversal as reversed', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversalOf(saved));

    expect(await repository.find(ADA, saved.id)).toEqual({
      ok: true,
      value: { entry: saved, reversed: true },
    });
  });

  it('reads many Entries by id, saying which are reversed, and leaves out what this User cannot read', async () => {
    const kept = entry({ memo: 'Kept' });
    const doomed = entry({ memo: 'Doomed' });
    const graces = entry({ owner: GRACE });
    await repository.save(ADA, kept);
    await repository.save(ADA, doomed);
    await repository.save(GRACE, graces);
    const reversal = reversalOf(doomed);
    await repository.saveReversal(ADA, reversal);

    const read = await repository.findMany(ADA, [kept.id, doomed.id, graces.id, reversal.id, entry().id]);

    expect(isOk(read) && read.value.toSorted((a, b) => a.entry.memo.localeCompare(b.entry.memo))).toEqual([
      { entry: doomed, reversed: true },
      { entry: kept, reversed: false },
    ]);
    expect(await repository.findMany(ADA, [])).toEqual(ok([]));
    expect(await repository.saveCorrections(ADA, [])).toEqual(ok(undefined));
  });

  it('stores a Reversal linked to the Entry it reverses, with its Title and lines', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    const reversal = reversalOf(saved);

    expect(isOk(await repository.saveReversal(ADA, reversal))).toBe(true);

    const rows = await database.execute<{ reverses: string; title: string; lines: number }>(
      sql`select reverses_entry_id as reverses, title, (select count(*)::int from entry_lines where entry_id = entries.id) as lines from entries where id = ${reversal.id}`,
    );
    expect(rows.rows).toEqual([{ reverses: saved.id, title: 'Stationers', lines: 2 }]);
  });

  it('refuses a second Reversal of one Entry as a conflict, and keeps the first alone', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversalOf(saved));

    const second = await repository.saveReversal(ADA, reversalOf(saved));

    expect(isErr(second) && second.error.code).toBe('CONFLICT');
    expect(await countEntries()).toBe(2);
    expect(logged).toEqual([]);
  });

  it('refuses a second Reversal written beside the first in the database itself', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversalOf(saved));

    const refused = database.execute(
      sql`insert into entries (id, user_id, entry_date, memo, created_at, reverses_entry_id) values ('01920000-0000-7000-8000-0000000000fe', ${ADA}, '2026-09-15', 'Again', now(), ${saved.id})`,
    );

    await expect(refused).rejects.toMatchObject({ cause: { code: '23505' } });
  });

  it('reports a Reversal the database cannot store as unavailable, and writes none of it', async () => {
    const saved = entry();
    await repository.save(ADA, saved);
    const reversal = reversalOf(saved);
    const refused: Reversal = {
      ...reversal,
      lines: reversal.lines.map((line, index) =>
        index === 1 ? { ...line, amount: Number.NaN as Money } : line,
      ),
    };

    const result = await repository.saveReversal(ADA, refused);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await countEntries()).toBe(1);
    expect(logged.map((fields) => fields.event)).toEqual(['entries.save_failed']);
  });

  it('leaves out a Reversal and the Entry it reverses, with no Search criteria and with each', async () => {
    const kept = entry({ entryDate: '2026-06-15', memo: 'Kept rent' });
    const doomed = entry({ entryDate: '2026-06-15', memo: 'Doomed rent' });
    await repository.save(ADA, kept);
    await repository.save(ADA, doomed);
    await repository.saveReversal(ADA, reversalOf(doomed));

    expect(await memosFound(NO_CRITERIA)).toEqual(['Kept rent']);
    expect(await memosFound({ from: '2026-06-01', to: '2026-06-30' })).toEqual(['Kept rent']);
    expect(await memosFound({ account: CASH })).toEqual(['Kept rent']);
    expect(await memosFound({ memo: 'rent' })).toEqual(['Kept rent']);
  });

  it('reads each titled Entry created since the instant given, with its Title as typed, its creation time and its lines in order', async () => {
    const salary = entry({
      title: 'Salary',
      createdAt: SINCE,
      lines: [
        { account: CASH, side: 'debit', amount: 300000 as Money },
        { account: EXPENSES, side: 'debit', amount: 20000 as Money },
        { account: SALES, side: 'credit', amount: 320000 as Money },
      ],
    });
    await repository.save(ADA, salary);

    expect(await repository.titledEntries(ADA, SINCE)).toEqual(
      ok([
        {
          id: salary.id,
          title: 'Salary',
          createdAt: SINCE,
          lines: [
            { account: CASH, side: 'debit', amount: 300000 },
            { account: EXPENSES, side: 'debit', amount: 20000 },
            { account: SALES, side: 'credit', amount: 320000 },
          ],
        },
      ]),
    );
  });

  it('leaves out an Entry created before the instant given, whatever its day', async () => {
    await repository.save(
      ADA,
      entry({ title: 'Stale', entryDate: '2026-09-30', createdAt: new Date(SINCE.getTime() - 1) }),
    );
    await repository.save(ADA, entry({ title: 'Backdated', entryDate: '2026-01-01', createdAt: SINCE }));

    expect(await titledFound(ADA)).toEqual(['Backdated']);
  });

  it('leaves out an Entry with no Title', async () => {
    await repository.save(ADA, entry({ title: '' }));
    await repository.save(ADA, entry({ title: 'Rent' }));

    expect(await titledFound(ADA)).toEqual(['Rent']);
  });

  it('leaves out a reversed Entry and its Reversal', async () => {
    const doomed = entry({ title: 'Gone' });
    await repository.save(ADA, doomed);
    await repository.save(ADA, entry({ title: 'Kept' }));
    await repository.saveReversal(ADA, reversalOf(doomed));

    expect(await titledFound(ADA)).toEqual(['Kept']);
  });

  it("keeps the titled Entries inside one User's books (ADR-0021)", async () => {
    await repository.save(ADA, entry({ title: 'Secret' }));
    await repository.save(GRACE, entry({ owner: GRACE, title: 'Mine' }));

    expect(await titledFound(GRACE)).toEqual(['Mine']);
    expect(await titledFound(ADA)).toEqual(['Secret']);
  });

  it('reports an unreachable database when reading the titled Entries', async () => {
    const result = await dead.titledEntries(ADA, SINCE);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.titles_failed']);
  });

  it('reports a stored titled line with a side that is not debit or credit', async () => {
    const saved = entry({ title: 'Broken' });
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.titledEntries(ADA, SINCE);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(result) && result.error.message).toContain(saved.id);
    expect(logged).toEqual([{ event: 'entries.stored_title_line_invalid', entryId: saved.id }]);
  });

  it('refuses an Entry whose line names a removed Account, as one the chart does not hold, and writes nothing', async () => {
    await markRemoved(CASH);

    const result = await repository.save(ADA, entry());

    expect(result).toEqual(NOT_IN_CHART(CASH));
    expect(await countEntries()).toBe(0);
    expect(logged).toEqual([]);
  });

  it('waits for a removal that holds an Account, then refuses the Entry once that Account is removed', async () => {
    const remover = createDatabase(databaseUrl);
    let saving: ReturnType<typeof repository.save> | undefined;

    await remover.database.transaction(async (transaction) => {
      await transaction.execute(sql`select id from accounts where id = ${CASH} for update`);
      saving = repository.save(ADA, entry());
      await locks.untilWaitingOnLock('for share');
      await transaction.execute(sql`update accounts set removed_at = now() where id = ${CASH}`);
    });
    await remover.close();

    expect(await saving).toEqual(NOT_IN_CHART(CASH));
    expect(await countEntries()).toBe(0);
  });

  it('writes an Entry once a removal that held its Account was refused and left it in the chart', async () => {
    const remover = createDatabase(databaseUrl);
    const saved = entry();
    let saving: ReturnType<typeof repository.save> | undefined;

    await remover.database.transaction(async (transaction) => {
      await transaction.execute(sql`select id from accounts where id = ${CASH} for update`);
      saving = repository.save(ADA, saved);
      await locks.untilWaitingOnLock('for share');
    });
    await remover.close();

    expect(await saving).toEqual(ok(undefined));
    expect(await found()).toEqual([saved]);
  });

  it('reports an unreachable database when reading one Entry or saving a Reversal', async () => {
    const saved = entry();
    const read = await dead.find(ADA, saved.id);
    const written = await dead.saveReversal(ADA, reversalOf(saved));

    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(written) && written.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual([
      'entries.find_failed',
      'entries.save_failed',
    ]);
  });

  it('reports an unreachable database when reading many Entries or saving Corrections', async () => {
    const saved = entry();
    const read = await dead.findMany(ADA, [saved.id]);
    const written = await dead.saveCorrections(ADA, [{ reversal: reversalOf(saved), replacement: entry() }]);

    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(written) && written.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual([
      'entries.find_many_failed',
      'entries.save_corrections_failed',
    ]);
  });
});

describe('accountTotals', () => {
  const JUNE = { from: '2026-06-01', to: '2026-06-30' };

  const lines = (debit: AccountId, credit: AccountId, amount: number): EntryDraft['lines'] => [
    { account: debit, side: 'debit', amount: amount as Money },
    { account: credit, side: 'credit', amount: amount as Money },
  ];

  async function totals(userId: UserId = ADA, range: OpenDayRange = JUNE) {
    const result = await repository.accountTotals(userId, range);
    expect(isOk(result)).toBe(true);
    return isOk(result)
      ? [...result.value].sort((first, second) => first.account.localeCompare(second.account))
      : [];
  }

  it('sums the debit amounts and the credit amounts of each Account a shown Entry line names', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-10', lines: lines(EXPENSES, CASH, 4000) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-11', lines: lines(CASH, EXPENSES, 1000) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-12', lines: lines(EXPENSES, CASH, 250) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-13', lines: lines(CASH, SALES, 12500) }));

    expect(await totals()).toEqual([
      { account: CASH, debit: 13500, credit: 4250 },
      { account: SALES, debit: 0, credit: 12500 },
      { account: EXPENSES, debit: 4250, credit: 1000 },
    ]);
  });

  it('counts an Entry dated on either end of the range, and none dated outside it', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-31', lines: lines(EXPENSES, CASH, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', lines: lines(EXPENSES, CASH, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-30', lines: lines(EXPENSES, CASH, 300) }));
    await repository.save(ADA, entry({ entryDate: '2026-07-01', lines: lines(EXPENSES, CASH, 4000) }));

    expect(await totals()).toEqual([
      { account: CASH, debit: 0, credit: 320 },
      { account: EXPENSES, debit: 320, credit: 0 },
    ]);
  });

  it('counts every shown Entry dated up to the last day, however early, when the range has no first day', async () => {
    await repository.save(ADA, entry({ entryDate: '1970-01-01', lines: lines(EXPENSES, CASH, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-30', lines: lines(EXPENSES, CASH, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-07-01', lines: lines(EXPENSES, CASH, 300) }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 4000) }));

    expect(await totals(ADA, { to: '2026-06-30' })).toEqual([
      { account: CASH, debit: 0, credit: 21 },
      { account: EXPENSES, debit: 21, credit: 0 },
    ]);
  });

  it('leaves out a deleted Entry and its Reversal, and the Entry a Correction replaced, while counting the replacement, when the range has no first day', async () => {
    const deleted = entry({ entryDate: '2001-01-01', lines: lines(EXPENSES, CASH, 2000) });
    const corrected = entry({ entryDate: '2001-01-02', lines: lines(EXPENSES, CASH, 4000) });
    const replacement = entry({ entryDate: '2001-01-02', lines: lines(EXPENSES, CASH, 3000) });
    await repository.save(ADA, entry({ entryDate: '2001-01-01', lines: lines(EXPENSES, CASH, 10) }));
    await repository.save(ADA, deleted);
    await repository.save(ADA, corrected);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.saveReversal(ADA, reversalOf(corrected));
    await repository.save(ADA, replacement);

    expect(await totals(ADA, { to: '2026-06-30' })).toEqual([
      { account: CASH, debit: 0, credit: 3010 },
      { account: EXPENSES, debit: 3010, credit: 0 },
    ]);
  });

  it('leaves out a deleted Entry and its Reversal, and the Entry a Correction replaced', async () => {
    const deleted = entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 2000) });
    const corrected = entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 4000) });
    const correction = entry({ entryDate: '2026-06-16', lines: lines(EXPENSES, CASH, 3000) });
    await repository.save(ADA, deleted);
    await repository.save(ADA, corrected);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.saveReversal(ADA, reversalOf(corrected));
    await repository.save(ADA, correction);

    expect(await totals()).toEqual([
      { account: CASH, debit: 0, credit: 3000 },
      { account: EXPENSES, debit: 3000, credit: 0 },
    ]);
  });

  it("sums one User's Entries for nobody else (ADR-0021)", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 700) }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 90) }));

    expect(await totals(GRACE)).toEqual([
      { account: graceAccount(CASH), debit: 0, credit: 90 },
      { account: graceAccount(EXPENSES), debit: 90, credit: 0 },
    ]);
    expect(await totals(ADA)).toEqual([
      { account: CASH, debit: 0, credit: 700 },
      { account: EXPENSES, debit: 700, credit: 0 },
    ]);
  });

  it('answers with no sums for a range no shown Entry is dated in', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-07-15' }));

    expect(await totals()).toEqual([]);
  });

  it('refuses sums too large for an amount to hold', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-06-16', lines: huge }));

    const result = await repository.accountTotals(ADA, JUNE);

    expect(isErr(result) && result.error.code).toBe('INVALID_AMOUNT');
    expect(logged).toEqual([]);
  });

  it('reports a stored line with a side that is not debit or credit when summing', async () => {
    const saved = entry({ entryDate: '2026-06-15' });
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.accountTotals(ADA, JUNE);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.stored_totals_invalid']);
  });

  it('reports an unreachable database as a result, never by throwing', async () => {
    const result = await dead.accountTotals(ADA, JUNE);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.account_totals_failed']);
  });
});

describe('dailyAccountTotals', () => {
  const FOOD_IN_JUNE = { account: EXPENSES, from: '2026-06-01', to: '2026-06-30' };

  const lines = (debit: AccountId, credit: AccountId, amount: number): EntryDraft['lines'] => [
    { account: debit, side: 'debit', amount: amount as Money },
    { account: credit, side: 'credit', amount: amount as Money },
  ];

  async function read(criteria: AccountCriteria, withOpening: boolean, userId: UserId = ADA) {
    const result = await repository.dailyAccountTotals(userId, criteria, withOpening);
    expect(isOk(result)).toBe(true);
    return isOk(result) ? result.value : { opening: { debit: 0, credit: 0 }, days: [] };
  }

  async function daily(criteria: AccountCriteria = FOOD_IN_JUNE, userId: UserId = ADA) {
    return (await read(criteria, false, userId)).days;
  }

  it('sums each side of the lines naming the Account on each day, in day order', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-12', lines: lines(EXPENSES, CASH, 250) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-10', lines: lines(EXPENSES, CASH, 4000) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-10', lines: lines(CASH, EXPENSES, 1000) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-10', lines: lines(EXPENSES, CASH, 5) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-11', lines: lines(CASH, SALES, 12500) }));

    expect(await daily()).toEqual([
      { day: '2026-06-10', debit: 4005, credit: 1000 },
      { day: '2026-06-12', debit: 250, credit: 0 },
    ]);
  });

  it('counts an Entry dated on either end of the range, and none dated outside it', async () => {
    for (const [entryDate, amount] of [
      ['2026-05-31', 1],
      ['2026-06-01', 20],
      ['2026-06-30', 300],
      ['2026-07-01', 4000],
    ] as const) {
      await repository.save(ADA, entry({ entryDate, lines: lines(EXPENSES, CASH, amount) }));
    }

    expect(await daily()).toEqual([
      { day: '2026-06-01', debit: 20, credit: 0 },
      { day: '2026-06-30', debit: 300, credit: 0 },
    ]);
  });

  it('sums what came before the range as the opening, only when it is asked for', async () => {
    for (const [entryDate, amount] of [
      ['2026-01-05', 5],
      ['2026-05-31', 10],
      ['2026-06-01', 200],
      ['2026-07-01', 3000],
    ] as const) {
      await repository.save(ADA, entry({ entryDate, lines: lines(EXPENSES, CASH, amount) }));
    }
    await repository.save(ADA, entry({ entryDate: '2026-05-01', lines: lines(CASH, EXPENSES, 7) }));
    const days = [{ day: '2026-06-01', debit: 200, credit: 0 }];

    expect(await read(FOOD_IN_JUNE, true)).toEqual({ opening: { debit: 15, credit: 7 }, days });
    expect(await read(FOOD_IN_JUNE, false)).toEqual({ opening: { debit: 0, credit: 0 }, days });
  });

  it.each([
    [
      'From empty',
      { to: '2026-06-30' },
      { debit: 0, credit: 0 },
      ['2026-01-05', '2026-06-01'],
    ],
    ['To empty', { from: '2026-06-01' }, { debit: 5, credit: 0 }, ['2026-06-01', '2026-07-01']],
    ['both ends empty', {}, { debit: 0, credit: 0 }, ['2026-01-05', '2026-06-01', '2026-07-01']],
  ])('opens and sums the days with %s', async (_case, ends, opening, days) => {
    for (const [entryDate, amount] of [
      ['2026-01-05', 5],
      ['2026-06-01', 200],
      ['2026-07-01', 3000],
    ] as const) {
      await repository.save(ADA, entry({ entryDate, lines: lines(EXPENSES, CASH, amount) }));
    }

    const summed = await read({ account: EXPENSES, ...ends }, true);

    expect(summed.opening).toEqual(opening);
    expect(summed.days.map(({ day }) => day)).toEqual(days);
  });

  it('sums no day and no opening with To empty and nothing on or after From', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-15', lines: lines(EXPENSES, CASH, 2000) }));

    expect(await read({ account: EXPENSES, from: '2026-06-01' }, true)).toEqual({ opening: { debit: 0, credit: 0 }, days: [] });
  });

  it("opens with none of another User's Entries, and none deleted", async () => {
    const deleted = entry({ entryDate: '2026-05-15', lines: lines(EXPENSES, CASH, 2000) });
    await repository.save(ADA, deleted);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-05-15', lines: lines(EXPENSES, CASH, 90) }));

    expect(await read(FOOD_IN_JUNE, true)).toEqual({ opening: { debit: 0, credit: 0 }, days: [] });
  });

  it('sums nothing when no Entry matches in the range, though what came before is past what an amount can hold', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-05-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-05-16', lines: huge }));

    expect(await read(FOOD_IN_JUNE, true)).toEqual({ opening: { debit: 0, credit: 0 }, days: [] });
  });

  it('refuses an opening past what an amount can hold when an Entry matches in the range', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-05-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-05-16', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 1) }));

    const result = await repository.dailyAccountTotals(ADA, FOOD_IN_JUNE, true);

    expect(isErr(result) && result.error.code).toBe('INVALID_AMOUNT');
  });

  it('opens and carries to the same balance as the totals through the last day', async () => {
    for (const [entryDate, debit, credit, amount] of [
      ['2026-03-01', CASH, SALES, 1000],
      ['2026-06-10', EXPENSES, CASH, 300],
      ['2026-06-30', CASH, SALES, 50],
      ['2026-07-01', CASH, SALES, 7000],
    ] as const) {
      await repository.save(ADA, entry({ entryDate, lines: lines(debit, credit, amount) }));
    }

    const sums = await repository.dailyAccountTotals(ADA, { ...FOOD_IN_JUNE, account: CASH }, true);
    const trend = accountTrend('asset', FOOD_IN_JUNE, sums);
    const totals = await repository.accountTotals(ADA, { to: FOOD_IN_JUNE.to });

    const total = isOk(totals) ? totals.value.find(({ account }) => account === CASH) : undefined;
    expect(trend.ok && trend.value).toMatchObject({ balance: 750 });
    expect(total === undefined ? undefined : total.debit - total.credit).toBe(750);
  });

  it("sums one User's Entries for nobody else", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 700) }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 90) }));

    expect(await daily()).toEqual([{ day: '2026-06-15', debit: 700, credit: 0 }]);
    expect(await daily(FOOD_IN_JUNE, GRACE)).toEqual([]);
  });

  it('leaves out a deleted Entry and its Reversal, and the Entry a Correction replaced', async () => {
    const deleted = entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 2000) });
    const corrected = entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 4000) });
    await repository.save(ADA, deleted);
    await repository.save(ADA, corrected);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.saveReversal(ADA, reversalOf(corrected));
    await repository.save(ADA, entry({ entryDate: '2026-06-16', lines: lines(EXPENSES, CASH, 3000) }));

    expect(await daily()).toEqual([{ day: '2026-06-16', debit: 3000, credit: 0 }]);
  });

  it.each([
    ['no term', {}],
    ['a Title term', { title: 'lunch' }],
    ['a memo term', { memo: '100%' }],
  ])('sums the same Entries Entry search matches with %s', async (_case, term) => {
    await repository.save(ADA, entry({ entryDate: '2026-06-10', title: 'Lunch', memo: 'paid 100% cash', lines: lines(EXPENSES, CASH, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-10', title: 'Taxi', memo: 'paid 1000', lines: lines(EXPENSES, CASH, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-10', title: 'Lunch', memo: 'elsewhere', lines: lines(CASH, SALES, 300) }));
    const criteria = { ...FOOD_IN_JUNE, ...term };

    const matched = (await found(ADA, criteria))
      .flatMap((one) => one.lines)
      .filter((line) => line.account === EXPENSES)
      .reduce((total, line) => total + line.amount, 0);

    expect(await daily(criteria)).toEqual([{ day: '2026-06-10', debit: matched, credit: 0 }]);
  });

  it('refuses sums too large for an amount to hold', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));

    const result = await repository.dailyAccountTotals(ADA, FOOD_IN_JUNE, false);

    expect(isErr(result) && result.error.code).toBe('INVALID_AMOUNT');
    expect(logged).toEqual([]);
  });

  it('reports a stored line with a side that is not debit or credit', async () => {
    const saved = entry({ entryDate: '2026-06-15' });
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.dailyAccountTotals(ADA, FOOD_IN_JUNE, false);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.stored_daily_totals_invalid']);
  });

  it('reports an unreachable database as a result, never by throwing', async () => {
    const result = await dead.dailyAccountTotals(ADA, FOOD_IN_JUNE, false);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.daily_account_totals_failed']);
  });
});

describe('monthlyAccountTotals', () => {
  const JUNE_TO_AUGUST: MonthRange = { from: '2026-06', to: '2026-08' };

  const lines = (debit: AccountId, credit: AccountId, amount: number): EntryDraft['lines'] => [
    { account: debit, side: 'debit', amount: amount as Money },
    { account: credit, side: 'credit', amount: amount as Money },
  ];

  const byAccount = <Sums extends { readonly account: AccountId }>(sums: readonly Sums[]): Sums[] =>
    [...sums].sort((first, second) => first.account.localeCompare(second.account));

  async function monthly(userId: UserId = ADA, range: MonthRange = JUNE_TO_AUGUST): Promise<TrendSums> {
    const result = await repository.monthlyAccountTotals(userId, range);
    expect(isOk(result)).toBe(true);
    return isOk(result)
      ? {
          opening: byAccount(result.value.opening),
          months: [...result.value.months].sort(
            (first, second) =>
              first.month.localeCompare(second.month) || first.account.localeCompare(second.account),
          ),
        }
      : { opening: [], months: [] };
  }

  it("sums each Account's debits and credits per calendar month of the range, and folds every earlier month into one opening amount", async () => {
    await repository.save(ADA, entry({ entryDate: '2001-01-01', lines: lines(CASH, CAPITAL, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-05-31', lines: lines(CASH, CAPITAL, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-05-01', lines: lines(EXPENSES, CASH, 5) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', lines: lines(CASH, SALES, 300) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-30', lines: lines(EXPENSES, CASH, 40) }));
    await repository.save(ADA, entry({ entryDate: '2026-08-31', lines: lines(EXPENSES, PAYABLE, 7000) }));

    expect(await monthly()).toEqual({
      opening: [
        { account: CASH, debit: 21, credit: 5 },
        { account: CAPITAL, debit: 0, credit: 21 },
        { account: EXPENSES, debit: 5, credit: 0 },
      ],
      months: [
        { month: '2026-06', account: CASH, debit: 300, credit: 40 },
        { month: '2026-06', account: SALES, debit: 0, credit: 300 },
        { month: '2026-06', account: EXPENSES, debit: 40, credit: 0 },
        { month: '2026-08', account: PAYABLE, debit: 0, credit: 7000 },
        { month: '2026-08', account: EXPENSES, debit: 7000, credit: 0 },
      ],
    });
  });

  it("counts an Entry on the range's last day, and none dated after it", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-08-31', lines: lines(EXPENSES, CASH, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-09-01', lines: lines(EXPENSES, CASH, 300) }));
    await repository.save(ADA, entry({ entryDate: '2099-01-01', lines: lines(EXPENSES, CASH, 4000) }));

    expect(await monthly()).toEqual({
      opening: [],
      months: [
        { month: '2026-08', account: CASH, debit: 0, credit: 20 },
        { month: '2026-08', account: EXPENSES, debit: 20, credit: 0 },
      ],
    });
  });

  it("counts an Entry on the range's first day in its first month, and one the day before in the opening amount", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-31', lines: lines(EXPENSES, CASH, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', lines: lines(EXPENSES, CASH, 20) }));

    expect(await monthly(ADA, { from: '2026-06', to: '2026-06' })).toEqual({
      opening: [
        { account: CASH, debit: 0, credit: 1 },
        { account: EXPENSES, debit: 1, credit: 0 },
      ],
      months: [
        { month: '2026-06', account: CASH, debit: 0, credit: 20 },
        { month: '2026-06', account: EXPENSES, debit: 20, credit: 0 },
      ],
    });
  });

  it('leaves out a deleted Entry and its Reversal, and the Entry a Correction replaced, while counting the replacement', async () => {
    const deleted = entry({ entryDate: '2001-01-01', lines: lines(EXPENSES, CASH, 2000) });
    const corrected = entry({ entryDate: '2026-07-02', lines: lines(EXPENSES, CASH, 4000) });
    const replacement = entry({ entryDate: '2026-07-02', lines: lines(EXPENSES, CASH, 3000) });
    await repository.save(ADA, entry({ entryDate: '2001-01-01', lines: lines(EXPENSES, CASH, 10) }));
    await repository.save(ADA, deleted);
    await repository.save(ADA, corrected);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.saveReversal(ADA, reversalOf(corrected));
    await repository.save(ADA, replacement);

    expect(await monthly()).toEqual({
      opening: [
        { account: CASH, debit: 0, credit: 10 },
        { account: EXPENSES, debit: 10, credit: 0 },
      ],
      months: [
        { month: '2026-07', account: CASH, debit: 0, credit: 3000 },
        { month: '2026-07', account: EXPENSES, debit: 3000, credit: 0 },
      ],
    });
  });

  it("sums one User's Entries for nobody else (ADR-0021)", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-01-15', lines: lines(EXPENSES, CASH, 700) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 70) }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-07-15', lines: lines(EXPENSES, CASH, 90) }));

    expect(await monthly(GRACE)).toEqual({
      opening: [],
      months: [
        { month: '2026-07', account: graceAccount(CASH), debit: 0, credit: 90 },
        { month: '2026-07', account: graceAccount(EXPENSES), debit: 90, credit: 0 },
      ],
    });
    expect((await monthly(ADA)).opening).toEqual([
      { account: CASH, debit: 0, credit: 700 },
      { account: EXPENSES, debit: 700, credit: 0 },
    ]);
  });

  it('answers with no sums when no shown Entry is dated on or before the last day', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-09-15' }));

    expect(await monthly()).toEqual({ opening: [], months: [] });
  });

  it('reads 600 months at once, keeping four digits in a year before 1000', async () => {
    await repository.save(ADA, entry({ entryDate: '0980-01-31', lines: lines(EXPENSES, CASH, 3) }));
    await repository.save(ADA, entry({ entryDate: '1029-12-31', lines: lines(EXPENSES, CASH, 4) }));

    expect((await monthly(ADA, { from: '0980-01', to: '1029-12' })).months.map(({ month }) => month)).toEqual([
      '0980-01',
      '0980-01',
      '1029-12',
      '1029-12',
    ]);
  });

  it.each([
    { where: 'in a month of the range', entryDate: '2026-06-15' },
    { where: 'in the opening amount', entryDate: '2026-05-15' },
  ])('refuses sums too large for an amount to hold $where', async ({ entryDate }) => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate, lines: huge }));
    await repository.save(ADA, entry({ entryDate, lines: huge }));

    const result = await repository.monthlyAccountTotals(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('INVALID_AMOUNT');
    expect(logged).toEqual([]);
  });

  it('reports an invalid side before a sum too large for an amount to hold', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-06-16', lines: huge }));
    await database.execute(sql`update entry_lines set side = 'minus'`);

    const result = await repository.monthlyAccountTotals(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged).toEqual([{ event: 'entries.stored_monthly_totals_invalid', accountId: CASH }]);
  });

  it('reports a stored line with a side that is not debit or credit when summing by month', async () => {
    const saved = entry({ entryDate: '2026-06-15' });
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.monthlyAccountTotals(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.stored_monthly_totals_invalid']);
  });

  it('reports an unreachable database as a result, never by throwing', async () => {
    const result = await dead.monthlyAccountTotals(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.monthly_account_totals_failed']);
  });
});

describe('monthlyAccountTotalsWithin', () => {
  const JUNE_TO_AUGUST: MonthRange = { from: '2026-06', to: '2026-08' };

  const lines = (debit: AccountId, credit: AccountId, amount: number): EntryDraft['lines'] => [
    { account: debit, side: 'debit', amount: amount as Money },
    { account: credit, side: 'credit', amount: amount as Money },
  ];

  async function within(userId: UserId = ADA, range: MonthRange = JUNE_TO_AUGUST): Promise<readonly MonthSums[]> {
    const result = await repository.monthlyAccountTotalsWithin(userId, range);
    expect(isOk(result)).toBe(true);
    return isOk(result)
      ? [...result.value].sort(
          (first, second) =>
            first.month.localeCompare(second.month) || first.account.localeCompare(second.account),
        )
      : [];
  }

  it("sums each Account's debits and credits per calendar month, from the range's first day through its last and nothing outside", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-05-31', lines: lines(EXPENSES, CASH, 1) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-01', lines: lines(CASH, SALES, 300) }));
    await repository.save(ADA, entry({ entryDate: '2026-06-30', lines: lines(EXPENSES, CASH, 40) }));
    await repository.save(ADA, entry({ entryDate: '2026-08-31', lines: lines(EXPENSES, CASH, 20) }));
    await repository.save(ADA, entry({ entryDate: '2026-09-01', lines: lines(EXPENSES, CASH, 5000) }));

    expect(await within()).toEqual([
      { month: '2026-06', account: CASH, debit: 300, credit: 40 },
      { month: '2026-06', account: SALES, debit: 0, credit: 300 },
      { month: '2026-06', account: EXPENSES, debit: 40, credit: 0 },
      { month: '2026-08', account: CASH, debit: 0, credit: 20 },
      { month: '2026-08', account: EXPENSES, debit: 20, credit: 0 },
    ]);
  });

  it('leaves out a deleted Entry and the Entry a Correction replaced, while counting the replacement', async () => {
    const deleted = entry({ entryDate: '2026-07-01', lines: lines(EXPENSES, CASH, 2000) });
    const corrected = entry({ entryDate: '2026-07-02', lines: lines(EXPENSES, CASH, 4000) });
    await repository.save(ADA, deleted);
    await repository.save(ADA, corrected);
    await repository.saveReversal(ADA, reversalOf(deleted));
    await repository.saveReversal(ADA, reversalOf(corrected));
    await repository.save(ADA, entry({ entryDate: '2026-07-02', lines: lines(EXPENSES, CASH, 3000) }));

    expect(await within()).toEqual([
      { month: '2026-07', account: CASH, debit: 0, credit: 3000 },
      { month: '2026-07', account: EXPENSES, debit: 3000, credit: 0 },
    ]);
  });

  it("sums one User's Entries for nobody else (ADR-0021)", async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: lines(EXPENSES, CASH, 70) }));
    await repository.save(GRACE, entry({ owner: GRACE, entryDate: '2026-07-15', lines: lines(EXPENSES, CASH, 90) }));

    expect(await within(GRACE)).toEqual([
      { month: '2026-07', account: graceAccount(CASH), debit: 0, credit: 90 },
      { month: '2026-07', account: graceAccount(EXPENSES), debit: 90, credit: 0 },
    ]);
  });

  it('refuses sums too large for an amount to hold', async () => {
    const huge = lines(EXPENSES, CASH, Number.MAX_SAFE_INTEGER);
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));
    await repository.save(ADA, entry({ entryDate: '2026-06-15', lines: huge }));

    const result = await repository.monthlyAccountTotalsWithin(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('INVALID_AMOUNT');
  });

  it('reports a stored line with a side that is not debit or credit', async () => {
    const saved = entry({ entryDate: '2026-06-15' });
    await repository.save(ADA, saved);
    await database.execute(
      sql`update entry_lines set side = 'minus' where entry_id = ${saved.id} and line_number = 1`,
    );

    const result = await repository.monthlyAccountTotalsWithin(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.stored_monthly_totals_invalid']);
  });

  it('reports an unreachable database as a result, never by throwing', async () => {
    const result = await dead.monthlyAccountTotalsWithin(ADA, JUNE_TO_AUGUST);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.monthly_account_totals_failed']);
  });
});

describe('createPostgresUnitOfWork', () => {
  it('commits a unit of work as one: the Reversal and the replacement are both stored', async () => {
    const original = entry({ memo: 'Original' });
    await repository.save(ADA, original);
    const replacement = entry({ memo: 'Replacement' });

    const done = await unitOfWork.run(async (entries) => {
      const reversed = await entries.saveReversal(ADA, reversalOf(original));
      if (!reversed.ok) return reversed;
      const saved = await entries.save(ADA, replacement);
      return saved.ok ? ok(replacement.id) : saved;
    });

    expect(done).toEqual(ok(replacement.id));
    expect(await found()).toEqual([replacement]);
    expect(await countEntries()).toBe(3);
  });

  it('rolls a unit of work back when the database refuses the replacement: no Reversal is left behind (ADR-0011)', async () => {
    const original = entry({ memo: 'Original' });
    await repository.save(ADA, original);

    const done = await unitOfWork.run(async (entries) => {
      const reversed = await entries.saveReversal(ADA, reversalOf(original));
      if (!reversed.ok) return reversed;
      return entries.save(ADA, { ...entry({ memo: 'Replacement' }), id: original.id });
    });

    expect(isErr(done) && done.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await countEntries()).toBe(1);
    expect(await repository.find(ADA, original.id)).toEqual(
      ok({ entry: original, reversed: false }),
    );
    expect(logged.map((fields) => fields.event)).toEqual(['entries.save_failed']);
  });

  it('rolls a unit of work back when the work answers with a refusal, and answers with it', async () => {
    const original = entry();
    await repository.save(ADA, original);
    const refusal = err(domainError('CONFLICT', 'Refused by the work.'));

    const done = await unitOfWork.run(async (entries) => {
      await entries.saveReversal(ADA, reversalOf(original));
      return refusal;
    });

    expect(done).toEqual(refusal);
    expect(await countEntries()).toBe(1);
    expect(logged).toEqual([]);
  });

  it('refuses a second Reversal inside a unit of work as a conflict, and stores nothing of it', async () => {
    const original = entry();
    await repository.save(ADA, original);
    await repository.saveReversal(ADA, reversalOf(original));

    const done = await unitOfWork.run(async (entries) => {
      const reversed = await entries.saveReversal(ADA, reversalOf(original));
      if (!reversed.ok) return reversed;
      return entries.save(ADA, entry({ memo: 'Replacement' }));
    });

    expect(isErr(done) && done.error.code).toBe('CONFLICT');
    expect(await countEntries()).toBe(2);
  });

  it('refuses a Correction whose replacement names a removed Account: neither the Reversal nor the replacement is written', async () => {
    const original = entry({
      lines: [
        { account: EXPENSES, side: 'debit', amount: 12500 as Money },
        { account: PAYABLE, side: 'credit', amount: 12500 as Money },
      ],
    });
    await repository.save(ADA, original);
    await markRemoved(CASH);

    const done = await unitOfWork.run(async (entries) => {
      const reversed = await entries.saveReversal(ADA, reversalOf(original));
      if (!reversed.ok) return reversed;
      return entries.save(ADA, entry({ memo: 'Replacement' }));
    });

    expect(done).toEqual(NOT_IN_CHART(CASH));
    expect(await countEntries()).toBe(1);
    expect(await repository.find(ADA, original.id)).toEqual(
      ok({ entry: original, reversed: false }),
    );
  });

  it('reverses several Entries as one: when a later Reversal loses a race, the earlier ones are not written (ADR-0011)', async () => {
    const first = entry({ memo: 'First' });
    const second = entry({ memo: 'Second' });
    const raced = entry({ memo: 'Raced' });
    for (const saved of [first, second, raced]) await repository.save(ADA, saved);
    await repository.saveReversal(ADA, reversalOf(raced));

    const done = await unitOfWork.run(async (entries) => {
      for (const original of [first, second, raced]) {
        const reversed = await entries.saveReversal(ADA, reversalOf(original));
        if (!reversed.ok) return reversed;
      }
      return ok(undefined);
    });

    expect(isErr(done) && done.error.code).toBe('CONFLICT');
    expect(await countEntries()).toBe(4);
    expect((await found()).map(({ memo }) => memo).toSorted()).toEqual(['First', 'Second']);
  });

  describe('saveCorrections', () => {
    const correct = (corrections: Parameters<typeof repository.saveCorrections>[1]) =>
      unitOfWork.run((entries) => entries.saveCorrections(ADA, corrections));

    it('stores many Corrections at once, past what one insert can carry', async () => {
      const lines = Array.from({ length: 100 }, (_, index) => ({
        account: index % 2 === 0 ? EXPENSES : CASH,
        side: index % 2 === 0 ? ('debit' as const) : ('credit' as const),
        amount: 100 as Money,
      }));
      const originals = Array.from({ length: 60 }, () => entry({ lines }));
      for (const original of originals) await repository.save(ADA, original);
      const corrections = originals.map((original) => ({
        reversal: reversalOf(original),
        replacement: entry({ lines, memo: 'Replacement' }),
      }));

      expect(await correct(corrections)).toEqual(ok(undefined));

      const after = await found();
      expect(after).toHaveLength(60);
      expect(after.every((one) => one.memo === 'Replacement' && one.lines.length === 100)).toBe(true);
    });

    it('refuses Corrections of an Entry reversed already as a conflict, and stores none of them', async () => {
      const fresh = entry({ memo: 'Fresh' });
      const raced = entry({ memo: 'Raced' });
      await repository.save(ADA, fresh);
      await repository.save(ADA, raced);
      await repository.saveReversal(ADA, reversalOf(raced));

      const saved = await correct(
        [fresh, raced].map((original) => ({ reversal: reversalOf(original), replacement: entry({ memo: 'Replacement' }) })),
      );

      expect(isErr(saved) && saved.error.code).toBe('CONFLICT');
      expect((await found()).map(({ memo }) => memo)).toEqual(['Fresh']);
    });

    it('refuses Corrections naming a removed Account, and stores none of them', async () => {
      const original = entry({
        lines: [
          { account: EXPENSES, side: 'debit', amount: 12500 as Money },
          { account: PAYABLE, side: 'credit', amount: 12500 as Money },
        ],
      });
      await repository.save(ADA, original);
      await markRemoved(CASH);

      const saved = await correct([{ reversal: reversalOf(original), replacement: entry({ memo: 'Replacement' }) }]);

      expect(saved).toEqual(NOT_IN_CHART(CASH));
      expect(await repository.find(ADA, original.id)).toEqual(ok({ entry: original, reversed: false }));
    });

    it('takes Corrections in one order, however they are given, so that two edits of the same Entries cannot deadlock', async () => {
      const earlier = entry({ memo: 'Earlier' });
      const later = entry({ memo: 'Later' });
      await repository.save(ADA, earlier);
      await repository.save(ADA, later);
      let correcting: ReturnType<typeof correct> | undefined;

      const first = await unitOfWork.run(async (entries) => {
        const reversed = await entries.saveReversal(ADA, reversalOf(earlier));
        if (!reversed.ok) return reversed;
        correcting = correct(
          [later, earlier].map((original) => ({ reversal: reversalOf(original), replacement: entry({ memo: 'Replacement' }) })),
        );
        await locks.untilWaitingOnLock('insert into "entries"');
        return entries.saveReversal(ADA, reversalOf(later));
      });

      expect(first).toEqual(ok(undefined));
      const second = await correcting;
      expect(second !== undefined && isErr(second) && second.error.code).toBe('CONFLICT');
      expect(await countEntries()).toBe(4);
    });
  });

  it('reports an unreachable database to a unit of work as unavailable, never by throwing', async () => {
    const done = await deadUnitOfWork.run((entries) => entries.save(ADA, entry()));

    expect(isErr(done) && done.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.unit_of_work_failed']);
  });
});

describe('countMatches', () => {
  const counted = async (
    criteria: SearchCriteria = NO_CRITERIA,
    userId: UserId = ADA,
  ): Promise<number | undefined> => {
    const result = await repository.countMatches(userId, criteria);
    expect(isOk(result)).toBe(true);
    return isOk(result) ? result.value : undefined;
  };

  const onCash = [
    { account: EXPENSES, side: 'debit', amount: 300 as Money },
    { account: CASH, side: 'credit', amount: 300 as Money },
  ] as const;

  it('counts nothing for a User with no Entries', async () => {
    expect(await counted()).toBe(0);
  });

  it('counts every shown Entry when no Search criterion narrows it', async () => {
    await repository.save(ADA, entry());
    await repository.save(ADA, entry());
    await repository.save(ADA, entry());

    expect(await counted()).toBe(3);
  });

  it('counts the same Entries a search reads, under each criterion alone and combined', async () => {
    await repository.save(ADA, entry({ entryDate: '2026-06-15', title: 'Rent', memo: 'June rent', lines: onCash }));
    await repository.save(ADA, entry({ entryDate: '2026-07-15', title: 'Rent', memo: 'July rent', lines: onCash }));
    await repository.save(ADA, entry({ entryDate: '2026-07-20', title: 'Coffee', memo: 'Beans' }));
    await repository.save(
      ADA,
      entry({
        entryDate: '2026-07-21',
        title: 'Rent',
        memo: 'Rent on account',
        lines: [
          { account: EXPENSES, side: 'debit', amount: 300 as Money },
          { account: PAYABLE, side: 'credit', amount: 300 as Money },
        ],
      }),
    );

    const criteria: readonly SearchCriteria[] = [
      NO_CRITERIA,
      { from: '2026-07-01' },
      { to: '2026-06-30' },
      { from: '2026-07-01', to: '2026-07-20' },
      { account: CASH },
      { account: PAYABLE },
      { title: 'RENT' },
      { memo: 'rent' },
      { from: '2026-07-01', account: CASH, title: 'rent', memo: 'JULY' },
      { memo: 'nothing like this' },
    ];
    const counts = await Promise.all(criteria.map((each) => counted(each)));

    expect(counts).toEqual((await Promise.all(criteria.map((each) => found(ADA, each)))).map((read) => read.length));
    expect(counts).toEqual([4, 3, 1, 2, 3, 1, 3, 3, 1, 0]);
  });

  it('counts an Entry once though several of its lines name the Account', async () => {
    await repository.save(
      ADA,
      entry({
        lines: [
          { account: CASH, side: 'debit', amount: 300 as Money },
          { account: CASH, side: 'debit', amount: 200 as Money },
          { account: SALES, side: 'credit', amount: 500 as Money },
        ],
      }),
    );

    expect(await counted({ account: CASH })).toBe(1);
  });

  it('counts a corrected Entry once and a deleted Entry not at all', async () => {
    const original = entry({ memo: 'Original' });
    const deleted = entry({ memo: 'Deleted' });
    await repository.save(ADA, original);
    await repository.save(ADA, deleted);
    await repository.saveReversal(ADA, reversalOf(original));
    await repository.save(ADA, entry({ memo: 'Corrected' }));
    await repository.saveReversal(ADA, reversalOf(deleted));

    expect(await counted()).toBe(1);
  });

  it("counts only one User's Entries", async () => {
    await repository.save(ADA, entry());
    await repository.save(GRACE, entry({ owner: GRACE }));
    await repository.save(GRACE, entry({ owner: GRACE }));

    expect(await counted(NO_CRITERIA, ADA)).toBe(1);
    expect(await counted(NO_CRITERIA, GRACE)).toBe(2);
  });

  it('reports an unreachable database as a result, logging an event of its own', async () => {
    const read = await dead.countMatches(ADA, NO_CRITERIA);

    expect(isErr(read) && read.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['entries.count_matches_failed']);
  });
});
