import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type UserId } from '@repo/contracts';
import {
  createGetAssetsAndLiabilities,
  createGetIncomeStatement,
  type StatementRow,
} from '@repo/core/entries';
import { type LogFields, type Logger } from '@repo/core/logging';
import {
  createPostgresAccountRepository,
  createPostgresEntryRepository,
  createPostgresEntryTemplateRepository,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { generateBooks } from './generate';
import { uuidIdentifiers } from './identifiers';
import { main } from './main';
import { runSeed, type SeedDependencies } from './run';
import { type RunParameters, type SeedRequest } from './scenario';
import { ko } from '../../../apps/web/messages/ko';
import { VOCABULARY } from './vocabulary';
import { ENTRIES_PER_CHUNK } from './writer';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const NOW = new Date('2026-12-04T10:00:00.000Z');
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

const { database, close } = createDatabase(databaseUrl);
const entries = createPostgresEntryRepository(databaseUrl, logger);
const accounts = createPostgresAccountRepository(databaseUrl, logger);
const getIncomeStatement = createGetIncomeStatement({ entries, accounts });
const getAssetsAndLiabilities = createGetAssetsAndLiabilities({ entries, accounts });

afterAll(async () => {
  await Promise.all([close(), entries.close(), accounts.close()]);
});

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  logged.length = 0;
});

const dependencies: SeedDependencies = {
  databaseUrl,
  logger,
  identifiers: uuidIdentifiers,
  now: () => NOW,
};

const typical = (overrides: Partial<SeedRequest> = {}): SeedRequest => ({
  scenario: 'typical',
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  reset: false,
  ...overrides,
});

async function seededUser(identifier: string): Promise<UserId> {
  const [row] = await database
    .select({ userId: schema.identities.userId })
    .from(schema.identities)
    .where(eq(schema.identities.providerSubject, identifier));
  if (row === undefined) {
    throw new Error(`${identifier} was not seeded`);
  }
  return row.userId as UserId;
}

const rowsOf = (rows: readonly StatementRow[]) =>
  rows.flatMap((row) => (row.kind === 'group' ? row.accounts : [row]));

const totalOf = (rows: readonly StatementRow[], name: string): number | undefined =>
  rowsOf(rows).find((row) => row.name === name)?.total;

async function countsOf() {
  const [users, groups, accountRows, entryRows, lines] = await Promise.all(
    [
      schema.users,
      schema.accountGroups,
      schema.accounts,
      schema.entries,
      schema.entryLines,
    ].map((table) => database.select({ count: sql<number>`count(*)::int` }).from(table)),
  );
  return {
    users: users?.[0]?.count,
    groups: groups?.[0]?.count,
    accounts: accountRows?.[0]?.count,
    entries: entryRows?.[0]?.count,
    lines: lines?.[0]?.count,
  };
}

function booksFor(parameters: Partial<RunParameters> = {}) {
  const generated = generateBooks({
    scenario: 'typical',
    version: 1,
    seed: 1,
    referenceDate: '2026-12-04',
    language: 'en',
    ...parameters,
  });
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  return generated.value;
}

const templates = createPostgresEntryTemplateRepository(databaseUrl, logger);

afterAll(async () => {
  await templates.close();
});

async function storedTemplates(identifier: string) {
  const listed = await templates.list(await seededUser(identifier));
  if (!listed.ok) {
    throw new Error(listed.error.message);
  }
  return listed.value;
}

describe('the frequent entries of the Typical Scenario', () => {
  it('stores every template of the books in their order, naming the stored Accounts', async () => {
    const result = await runSeed(typical(), dependencies);
    const ids = result.ok && result.value.outcome === 'created' ? result.value.ids : undefined;

    const books = booksFor();
    const stored = await storedTemplates('seed-typical-en');
    expect(books.templates.length).toBeGreaterThanOrEqual(3);
    expect(
      stored.map(({ title, memo, repeat, lines }) => ({ title, memo, repeat, lines })),
    ).toEqual(
      books.templates.map(({ title, memo, repeat, lines }) => ({
        title,
        memo,
        repeat,
        lines: lines.map(({ account, side, amount }) => ({
          account: account === null ? null : ids?.get(account),
          side,
          amount,
        })),
      })),
    );
    expect(stored.some((template) => template.lines.some((line) => line.amount === null))).toBe(true);
    expect(stored.some((template) => template.lines.length > 2)).toBe(true);
    expect(stored.some((template) => template.repeat !== null)).toBe(true);
    expect(stored.some((template) => template.repeat === null)).toBe(true);
  });

  it.each(['ko', 'ja'] as const)('words them in %s', async (language) => {
    await runSeed(typical({ language }), dependencies);

    const stored = await storedTemplates(`seed-typical-${language}`);
    expect(stored.map(({ title }) => title)).toEqual(booksFor({ language }).templates.map(({ title }) => title));
    expect(stored.map(({ title }) => title)).not.toEqual(booksFor().templates.map(({ title }) => title));
  });

  it('leaves the Seed User and its templates as they were when writing the templates fails after the delete', async () => {
    await runSeed(typical(), dependencies);
    const before = await storedTemplates('seed-typical-en');

    const result = await runSeed(typical({ reset: true }), {
      ...dependencies,
      identifiers: {
        ...uuidIdentifiers,
        newEntryTemplateId: () => {
          throw new Error('no more ids');
        },
      },
    });

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await storedTemplates('seed-typical-en')).toEqual(before);
    expect((await countsOf()).entries).toBe(booksFor().entries.length);
  });

  it('replaces them when the Seed User is reset, and leaves those of another Seed User', async () => {
    await runSeed(typical(), dependencies);
    await runSeed(typical({ language: 'ko' }), dependencies);
    const before = await storedTemplates('seed-typical-en');
    const korean = await storedTemplates('seed-typical-ko');

    await runSeed(typical({ reset: true }), dependencies);

    const after = await storedTemplates('seed-typical-en');
    expect(after.map(({ title }) => title)).toEqual(before.map(({ title }) => title));
    expect(after.some(({ id }) => before.some((old) => old.id === id))).toBe(false);
    expect(await storedTemplates('seed-typical-ko')).toEqual(korean);
    const [{ total }] = (await database.execute<{ total: number }>(sql`select count(*)::int as total from entry_templates`)).rows as [{ total: number }];
    expect(total).toBe(after.length + korean.length);
  });
});

describe('the Budgets of the Typical Scenario', () => {
  const storedBudgets = async (identifier: string) =>
    database
      .select({ account: schema.budgets.accountId, month: schema.budgets.month, amount: schema.budgets.amount })
      .from(schema.budgets)
      .where(eq(schema.budgets.userId, await seededUser(identifier)));

  const sorted = (rows: readonly { account: string | undefined; month: string; amount: number }[]) =>
    rows.map(({ account, month, amount }) => `${month} ${String(account)} ${String(amount)}`).toSorted();

  it('stores every Budget of the books against the stored Accounts', async () => {
    const result = await runSeed(typical(), dependencies);
    const ids = result.ok && result.value.outcome === 'created' ? result.value.ids : undefined;

    const expected = booksFor().budgets.flatMap(({ month, amounts }) =>
      amounts.map(({ account, amount }) => ({ account: ids?.get(account), month: `${month}-01`, amount })),
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(sorted(await storedBudgets('seed-typical-en'))).toEqual(sorted(expected));
  });

  it('keeps the Budgets as they were when a reset fails after they were written', async () => {
    await runSeed(typical(), dependencies);
    const before = sorted(await storedBudgets('seed-typical-en'));
    let issued = 0;

    const result = await runSeed(typical({ reset: true }), {
      ...dependencies,
      identifiers: {
        ...uuidIdentifiers,
        newEntryId: () => {
          issued += 1;
          return issued === 1 ? 'not-an-id' as ReturnType<typeof uuidIdentifiers.newEntryId> : uuidIdentifiers.newEntryId();
        },
      },
    });

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(sorted(await storedBudgets('seed-typical-en'))).toEqual(before);
  });
});

describe('runSeed of the Typical Scenario', () => {
  it('writes the generated Accounts, Account groups and Entries for the Seed User in chunks', async () => {
    const result = await runSeed(typical(), dependencies);

    const books = booksFor();
    expect(result.ok && result.value).toMatchObject({
      identifier: 'seed-typical-en',
      outcome: 'created',
      parameters: { scenario: 'typical', version: 8, seed: 1, referenceDate: '2026-12-04', language: 'en' },
    });
    expect(books.entries.length).toBeGreaterThan(ENTRIES_PER_CHUNK * 5);
    expect(await countsOf()).toEqual({
      users: 1,
      groups: books.starting.groups.length + books.added.groups.length,
      accounts: books.starting.accounts.length + books.added.accounts.length,
      entries: books.entries.length,
      lines: books.entries.reduce((sum, entry) => sum + entry.lines.length, 0),
    });
  });

  it('stores as fixed the Accounts the books mark, the starting salary among them', async () => {
    await runSeed(typical(), dependencies);

    const books = booksFor();
    const marked = [...books.starting.accounts, ...books.added.accounts].filter(({ fixed }) => fixed);
    const stored = await database
      .select({ name: schema.accounts.name })
      .from(schema.accounts)
      .where(eq(schema.accounts.fixed, true));

    expect(stored.map(({ name }) => name).toSorted()).toEqual(marked.map(({ name }) => name).toSorted());
    expect(stored.map(({ name }) => name)).toContain('Salary');
  });

  it('writes only balanced Entries, each with its entered at and every line inside its Account Active period', async () => {
    await runSeed(typical(), dependencies);

    const unbalanced = await database.execute(sql`
      select entry_id from entry_lines
      group by entry_id
      having sum(case side when 'debit' then amount else -amount end) <> 0
        or count(*) < 2
    `);
    const outside = await database.execute(sql`
      select l.entry_id from entry_lines l
      join entries e on e.id = l.entry_id
      join accounts a on a.id = l.account_id
      where e.entry_date < a.active_from
        or (a.active_until is not null and e.entry_date > a.active_until)
    `);
    const wrongEnteredAt = await database.execute(sql`
      select id from entries
      where (entry_date <= '2026-12-04' and (entered_at at time zone 'UTC')::date <> entry_date)
        or (entry_date > '2026-12-04' and (entered_at at time zone 'UTC')::date >= '2026-12-04')
    `);

    expect(unbalanced.rows).toEqual([]);
    expect(outside.rows).toEqual([]);
    expect(wrongEnteredAt.rows).toEqual([]);
  });

  it('attaches the books to the starting Accounts the Seed User was created with', async () => {
    await runSeed(typical({ language: 'ko' }), dependencies);

    const [opening] = await database
      .select({ lines: sql<number>`count(${schema.entryLines.entryId})::int` })
      .from(schema.accounts)
      .innerJoin(schema.entryLines, eq(schema.entryLines.accountId, schema.accounts.id))
      .where(eq(schema.accounts.name, ko.startingChart.bankDeposits.name));
    const duplicates = await database.execute(sql`
      select name from accounts group by name having count(*) > 1
    `);

    expect(opening?.lines).toBeGreaterThan(100);
    expect(duplicates.rows).toEqual([]);
  });

  it('keeps the Entries and Accounts of one Seed User away from another', async () => {
    await runSeed(typical(), dependencies);
    await runSeed(typical({ language: 'ko' }), dependencies);

    const english = await seededUser('seed-typical-en');
    const korean = await seededUser('seed-typical-ko');
    const stored = await database
      .select({ userId: schema.accounts.userId, name: schema.accounts.name })
      .from(schema.accounts);
    expect(stored.filter(({ userId }) => userId === korean).map(({ name }) => name)).toContain(VOCABULARY.ko.accounts.rent);
    expect(stored.filter(({ userId }) => userId === english).map(({ name }) => name)).toContain('Rent');
    const crossed = await database.execute(sql`
      select l.entry_id from entry_lines l
      join entries e on e.id = l.entry_id
      join accounts a on a.id = l.account_id
      where e.user_id <> a.user_id
    `);
    expect(crossed.rows).toEqual([]);
  });

  describe('read through the Income statement and Assets and liabilities use cases', () => {
    it('reports the salary, bonus, rent and payroll deductions of a year as scheduled', async () => {
      await runSeed(typical(), dependencies);
      const auth = { userId: await seededUser('seed-typical-en') };

      const statement = await getIncomeStatement(auth, { from: '2025-01-01', to: '2025-12-31' });

      expect(statement.ok).toBe(true);
      if (!statement.ok) {
        return;
      }
      expect(totalOf(statement.value.revenue.rows, 'Salary')).toBe(11 * 4400 + 4700);
      expect(totalOf(statement.value.revenue.rows, 'Bonus')).toBe(2 * 1800);
      expect(totalOf(statement.value.expense.rows, 'Rent')).toBe(11 * 1150 + 1200);
      expect(totalOf(statement.value.expense.rows, 'Payroll deductions')).toBe(11 * 528 + 564);
      expect(totalOf(statement.value.expense.rows, 'Internet')).toBe(12 * 42);
      expect(statement.value.netIncome).toBeGreaterThan(0);
    });

    it('reports net worth on the reference date as the opening balances plus everything earned since', async () => {
      await runSeed(typical(), dependencies);
      const auth = { userId: await seededUser('seed-typical-en') };

      const earned = await getIncomeStatement(auth, { from: '2024-12-01', to: '2026-12-04' });
      const position = await getAssetsAndLiabilities(auth, '2026-12-04');

      expect(earned.ok && position.ok).toBe(true);
      if (!earned.ok || !position.ok) {
        return;
      }
      const opening = 8500 + 14000 + 6000 + 250 - 620;
      expect(position.value.netWorth).toBe(opening + earned.value.netIncome);
      expect(position.value.assets.total - position.value.liabilities.total).toBe(
        position.value.netWorth,
      );
      expect(totalOf(position.value.assets.rows, 'Emergency fund')).toBeGreaterThan(opening / 10);
      expect(totalOf(position.value.liabilities.rows, 'Credit card payable')).toBeGreaterThan(0);
    });

    it('shows an Account closed before the reference date nowhere in its position, and a later one only once active', async () => {
      await runSeed(typical(), dependencies);
      const auth = { userId: await seededUser('seed-typical-en') };

      const early = await getAssetsAndLiabilities(auth, '2024-12-15');
      const now = await getAssetsAndLiabilities(auth, '2026-12-04');

      expect(early.ok && now.ok).toBe(true);
      if (!early.ok || !now.ok) {
        return;
      }
      const names = (rows: readonly StatementRow[]) => rowsOf(rows).map((row) => row.name);
      expect(names(early.value.liabilities.rows)).toContain('Department store card');
      expect(names(early.value.liabilities.rows)).not.toContain('Rewards credit card');
      expect(names(now.value.liabilities.rows)).toContain('Rewards credit card');
      expect(names(now.value.liabilities.rows)).not.toContain('Department store card');
      expect(names(now.value.liabilities.rows)).not.toContain('Phone installment plan');
    });

    it('reports the books in the Language of the Seed User', async () => {
      await runSeed(typical({ language: 'ja' }), dependencies);
      const auth = { userId: await seededUser('seed-typical-ja') };

      const statement = await getIncomeStatement(auth, { from: '2025-01-01', to: '2025-12-31' });

      expect(statement.ok).toBe(true);
      if (statement.ok) {
        expect(totalOf(statement.value.expense.rows, VOCABULARY.ja.accounts.rent)).toBe(11 * 1150 * 150 + 1200 * 150);
      }
    });
  });

  describe('lifecycle', () => {
    it('writes nothing when rerun with the same parameters', async () => {
      await runSeed(typical(), dependencies);
      const counts = await countsOf();

      const again = await runSeed(typical(), dependencies);

      expect(again.ok && again.value.outcome).toBe('exists');
      expect(await countsOf()).toEqual(counts);
    });

    it('replaces the books of a Seed User it resets, with the books of the new parameters', async () => {
      await runSeed(typical({ seed: 1 }), dependencies);
      const before = await seededUser('seed-typical-en');

      const reset = await runSeed(typical({ seed: 2, reset: true }), dependencies);

      expect(reset.ok && reset.value.outcome).toBe('reset');
      const after = await seededUser('seed-typical-en');
      expect(after).not.toBe(before);
      const books = booksFor({ seed: 2 });
      expect((await countsOf()).entries).toBe(books.entries.length);
      expect((await countsOf()).users).toBe(1);
    });

    it('leaves nothing of a Seed User whose books fail part-way through the Entries', async () => {
      let issued = 0;
      const result = await runSeed(typical(), {
        ...dependencies,
        identifiers: {
          ...uuidIdentifiers,
          newEntryId: () => {
            issued += 1;
            if (issued > ENTRIES_PER_CHUNK + 10) {
              throw new Error('no more ids');
            }
            return uuidIdentifiers.newEntryId();
          },
        },
      });

      expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(await countsOf()).toEqual({ users: 0, groups: 0, accounts: 0, entries: 0, lines: 0 });
    });
  });

  it('prints the Scenario with its version and the Seed User through the command', async () => {
    const out: string[] = [];

    const code = await main(
      ['typical', '--seed', '3', '--date', '2026-12-04', '--locale', 'ko'],
      { DATABASE_URL: databaseUrl },
      { out: (line) => out.push(line), error: () => undefined },
    );

    expect(code).toBe(0);
    expect(out.join('\n')).toContain('Scenario: typical (version 8)');
    expect(out.join('\n')).toContain('Created Seed User seed-typical-ko.');
    expect((await countsOf()).entries).toBe(booksFor({ seed: 3, language: 'ko' }).entries.length);
  });
});
