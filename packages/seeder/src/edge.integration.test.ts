import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type UserId } from '@repo/contracts';
import {
  createGetAssetsAndLiabilities,
  createGetAssetsAndLiabilitiesTrend,
  createGetIncomeStatement,
  createSearchEntries,
  shareOfTotal,
  type StatementRow,
  type StatementSection,
} from '@repo/core/entries';
import { type LogFields, type Logger } from '@repo/core/logging';
import {
  createPostgresAccountRepository,
  createPostgresEntryRepository,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { parseRequest } from './cli';
import { generateEdge } from './edge';
import { type Expectation } from './edge-catalog';
import { uuidIdentifiers } from './identifiers';
import { runSeed, type SeedDependencies } from './run';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const NOW = new Date('2026-12-04T10:00:00.000Z');
const REFERENCE_DATE = '2026-12-04';
const logged: LogFields[] = [];
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
  },
};

const { database, close } = createDatabase(databaseUrl);
const entries = createPostgresEntryRepository(databaseUrl, logger);
const accounts = createPostgresAccountRepository(databaseUrl, logger);
const getIncomeStatement = createGetIncomeStatement({ entries, accounts });
const getAssetsAndLiabilities = createGetAssetsAndLiabilities({ entries, accounts });
const getTrend = createGetAssetsAndLiabilitiesTrend({ entries, accounts });
const searchEntries = createSearchEntries({ entries, accounts });

const dependencies: SeedDependencies = {
  databaseUrl,
  logger,
  identifiers: uuidIdentifiers,
  now: () => NOW,
};

const generated = generateEdge({ seed: 1, referenceDate: REFERENCE_DATE, language: 'en' });
if (!generated.ok) {
  throw new Error(generated.error.message);
}
const { cases } = generated.value;

async function seedEdge(argv: readonly string[]) {
  const requests = parseRequest(['edge', '--date', REFERENCE_DATE, ...argv]);
  if (!requests.ok) {
    throw new Error(requests.error.message);
  }
  const reports = [];
  for (const each of requests.value) {
    reports.push(await runSeed(each, dependencies));
  }
  return reports;
}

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

beforeAll(async () => {
  await database.execute(sql`truncate table users cascade`);
  const reports = await seedEdge([]);
  expect(reports.every((report) => report.ok)).toBe(true);
});

afterAll(async () => {
  await Promise.all([close(), entries.close(), accounts.close()]);
});

const accountsOf = (rows: readonly StatementRow[]) =>
  rows.flatMap((row) => (row.kind === 'group' ? row.accounts : [row]));

const namesOf = (rows: readonly StatementRow[]): readonly string[] => [
  ...rows.map((row) => row.name),
  ...accountsOf(rows).map((row) => row.name),
];

const totalsOf = (section: StatementSection, names: Readonly<Record<string, number>>) =>
  Object.fromEntries(
    Object.keys(names).map((name) => [name, accountsOf(section.rows).find((row) => row.name === name)?.total]),
  );

function shareOf(sections: readonly StatementSection[], name: string): number | null {
  for (const section of sections) {
    const row = [...section.rows, ...accountsOf(section.rows)].find((each) => each.name === name);
    if (row !== undefined) {
      return shareOfTotal(row.total, section.total) ?? null;
    }
  }
  throw new Error(`No row named ${name}`);
}

async function check(userId: UserId, expectation: Expectation): Promise<void> {
  const auth = { userId };
  switch (expectation.kind) {
    case 'income': {
      const result = await getIncomeStatement(auth, { from: expectation.from, to: expectation.to });
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      const { revenue, expense, netIncome } = result.value;
      const sections = [revenue, expense];
      const named = expectation.accounts ?? {};
      expect(
        Object.fromEntries(
          Object.keys(named).map((name) => [
            name,
            sections.map((section) => totalsOf(section, { [name]: 0 })[name]).find((total) => total !== undefined),
          ]),
        ),
      ).toEqual(named);
      const groups = expectation.groups ?? {};
      expect(
        Object.fromEntries(
          Object.keys(groups).map((name) => [
            name,
            sections.flatMap((section) => section.rows).find((row) => row.kind === 'group' && row.name === name)
              ?.total,
          ]),
        ),
      ).toEqual(groups);
      if (expectation.revenue !== undefined) {
        expect(revenue.total).toBe(expectation.revenue);
      }
      if (expectation.expense !== undefined) {
        expect(expense.total).toBe(expectation.expense);
      }
      if (expectation.netIncome !== undefined) {
        expect(netIncome).toBe(expectation.netIncome);
      }
      for (const [name, share] of Object.entries(expectation.shares ?? {})) {
        const actual = shareOf(sections, name);
        if (share === null) {
          expect(actual, name).toBeNull();
        } else {
          expect(actual, name).toBeCloseTo(share, 9);
        }
      }
      const shown = sections.flatMap((section) => namesOf(section.rows));
      for (const name of expectation.absent ?? []) {
        expect(shown, name).not.toContain(name);
      }
      const topLevel = sections.flatMap((section) =>
        section.rows.filter((row) => row.kind === 'account').map((row) => row.name),
      );
      for (const name of expectation.ungrouped ?? []) {
        expect(topLevel, name).toContain(name);
      }
      return;
    }
    case 'balances': {
      const result = await getAssetsAndLiabilities(auth, expectation.on);
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      const sections = [result.value.assets, result.value.liabilities];
      const named = expectation.accounts ?? {};
      expect(
        Object.fromEntries(
          Object.keys(named).map((name) => [
            name,
            sections.map((section) => totalsOf(section, { [name]: 0 })[name]).find((total) => total !== undefined),
          ]),
        ),
      ).toEqual(named);
      const shown = sections.flatMap((section) => namesOf(section.rows));
      for (const name of expectation.absent ?? []) {
        expect(shown, name).not.toContain(name);
      }
      return;
    }
    case 'trend': {
      const result = await getTrend(auth, { from: expectation.from, to: expectation.to });
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(result.value.months).toHaveLength(expectation.count);
      expect(result.value.recorded).toBe(true);
      for (const [month, expected] of Object.entries(expectation.months)) {
        const found = result.value.months.find((each) => each.month === month);
        expect({ month, found: found && { assets: found.totalAssets, liabilities: found.totalLiabilities, netWorth: found.netWorth } }).toEqual({
          month,
          found: expected,
        });
      }
      return;
    }
    case 'search': {
      const { kind: _kind, entries: expected, account, ...criteria } = expectation;
      const chart = await accounts.readChart(userId);
      expect(chart.ok).toBe(true);
      const id =
        account === undefined || !chart.ok
          ? undefined
          : chart.value.accounts.find((each) => each.name === account)?.id;
      expect(id !== undefined || account === undefined, `Account ${String(account)}`).toBe(true);
      const result = await searchEntries(auth, { ...criteria, ...(id === undefined ? {} : { account: id }) });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.map((entry) => ({ date: entry.entryDate, title: entry.title, total: entry.total }))).toEqual(
          expected,
        );
      }
    }
  }
}

describe('the expected results of the Edge Cases catalog, read through the use cases', () => {
  it.each(cases.map((each) => [each.id, each] as const))('%s', async (_id, each) => {
    const userId = await seededUser(each.seedUser);

    for (const expectation of each.expected) {
      await check(userId, expectation);
    }
  });

  it('is complete: every Case in the catalog has a Seed User that was seeded', async () => {
    const stored = await database.select({ subject: schema.identities.providerSubject }).from(schema.identities);

    expect(new Set(cases.map((each) => each.seedUser))).toEqual(new Set(stored.map(({ subject }) => subject)));
  });
});

describe('seeding the Edge Cases Scenario', () => {
  it('stores the Reversal of every deleted Entry and Correction against the Entry it reverses', async () => {
    const [stored] = await database.execute<{ reversals: number; linked: number }>(sql`
      select count(*)::int as reversals,
             count(*) filter (where r.date_matches)::int as linked
      from (
        select e.id, (e.entry_date = o.entry_date) as date_matches
        from entries e join entries o on o.id = e.reverses_entry_id
      ) r
    `).then((result) => result.rows);

    expect(stored).toEqual({ reversals: 6, linked: 6 });
  });

  it('stores the Entered at the catalog gives, a Correction keeping that of its first Entry', async () => {
    const userId = await seededUser('seed-edge-en');
    const stored = await database
      .select({ title: schema.entries.title, enteredAt: schema.entries.enteredAt, entryDate: schema.entries.entryDate })
      .from(schema.entries)
      .where(eq(schema.entries.userId, userId));
    const chain = stored.filter((row) => row.title === 'Bill corrected twice');

    expect(chain).toHaveLength(5);
    expect(new Set(chain.map((row) => row.enteredAt.getTime())).size).toBe(3);
    const first = Math.min(...chain.map((row) => row.enteredAt.getTime()));
    expect(chain.filter((row) => row.enteredAt.getTime() === first)).toHaveLength(3);
  });

  it('writes nothing when rerun with the same parameters', async () => {
    const before = await database.execute(sql`select count(*)::int as entries from entries`);

    const reports = await seedEdge([]);

    expect(reports.map((report) => report.ok && report.value.outcome)).toEqual(['exists', 'exists', 'exists', 'exists']);
    expect(await database.execute(sql`select count(*)::int as entries from entries`)).toMatchObject({
      rows: before.rows,
    });
  });

  it('stops on different parameters and resets every Seed User of the Scenario when asked', async () => {
    const mismatched = await seedEdge(['--seed', '2']);
    expect(mismatched.every((report) => !report.ok && report.error.code === 'CONFLICT')).toBe(true);

    const reset = await seedEdge(['--seed', '2', '--reset']);

    expect(reset.map((report) => report.ok && report.value.outcome)).toEqual(['reset', 'reset', 'reset', 'reset']);
    const [users] = await database.execute<{ count: number }>(sql`select count(*)::int as count from users`).then((result) => result.rows);
    expect(users?.count).toBe(4);
  });
});
