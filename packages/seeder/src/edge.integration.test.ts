import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  userIdSchema,
  type EntryId,
  type Language,
  type UserId,
} from '@repo/contracts';
import { createGetBudgetReport, percentageOf, type BudgetAccountRow } from '@repo/core/budget';
import {
  createAddEntryTemplate,
  createGetEntryTemplates,
  shownOccurrence,
} from '@repo/core/entry-templates';
import { money, moneyToMinorUnits } from '@repo/core/money';
import {
  createGetAccountTrend,
  createGetAssetsAndLiabilities,
  createGetAssetsAndLiabilitiesTrend,
  createGetIncomeStatement,
  createGetIncomeStatementTrend,
  createSearchEntries,
  shareOfTotal,
  type StatementAccount,
  type StatementGroup,
  type StatementSection,
} from '@repo/core/entries';
import { type LogFields, type Logger } from '@repo/core/logging';
import {
  createPostgresAccountRepository,
  createPostgresBudgetRepository,
  createPostgresEntryRepository,
  createPostgresEntryTemplateRepository,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { parseRequest } from './cli';
import { generateEdge } from './edge';
import { type Expectation, type Ref } from './edge-catalog';
import { uuidIdentifiers } from './identifiers';
import { runSeed, type SeedDependencies } from './run';
import { type StoredIds } from './scenario';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const NOW = new Date('2026-12-04T10:00:00.000Z');
const REFERENCE_DATE = '2026-12-04';
const LANGUAGES = ['en', 'ko', 'ja'] as const satisfies readonly Language[];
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
const templates = createPostgresEntryTemplateRepository(databaseUrl, logger);
const getEntryTemplates = createGetEntryTemplates({ templates });
const addEntryTemplate = createAddEntryTemplate({
  templates,
  accounts,
  newEntryTemplateId: uuidIdentifiers.newEntryTemplateId,
});
const budgets = createPostgresBudgetRepository(databaseUrl, logger);
const getBudgetReport = createGetBudgetReport({ entries, accounts, budgets });
const getIncomeStatement = createGetIncomeStatement({ entries, accounts });
const getAssetsAndLiabilities = createGetAssetsAndLiabilities({ entries, accounts });
const getTrend = createGetAssetsAndLiabilitiesTrend({ entries, accounts });
const getIncomeStatementTrend = createGetIncomeStatementTrend({ entries, accounts });
const searchEntries = createSearchEntries({ entries, accounts });
const getAccountTrend = createGetAccountTrend({ entries, accounts });

function moneyOf(minorUnits: number) {
  const made = money(minorUnits);
  return made.ok ? made.value : undefined;
}

function must<Value>(value: Value | undefined, what: string): Value {
  if (value === undefined) {
    throw new Error(`Expected ${what}`);
  }
  return value;
}

function edgeOf(language: Language) {
  const generated = generateEdge({ seed: 1, referenceDate: REFERENCE_DATE, language });
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  return generated.value;
}

const EDGES = LANGUAGES.map((language) => ({ language, ...edgeOf(language) }));

const stored = new Map<string, StoredIds>();

function requestsOf(argv: readonly string[]) {
  const requests = parseRequest(argv);
  if (!requests.ok) {
    throw new Error(requests.error.message);
  }
  return requests.value;
}

const dependencies: SeedDependencies = {
  databaseUrl,
  logger,
  identifiers: uuidIdentifiers,
  now: () => NOW,
};

async function seedEdge(language: Language): Promise<void> {
  for (const request of requestsOf(['edge', '--date', REFERENCE_DATE, '--locale', language])) {
    const report = await runSeed(request, dependencies);
    if (!report.ok) {
      throw new Error(report.error.message);
    }
    if (report.value.outcome === 'exists') {
      throw new Error(`${report.value.identifier} was seeded already`);
    }
    stored.set(report.value.identifier, report.value.ids);
  }
}

async function seededUser(identifier: string): Promise<UserId> {
  const [row] = await database
    .select({ userId: schema.identities.userId })
    .from(schema.identities)
    .where(eq(schema.identities.providerSubject, identifier));
  return userIdSchema.parse(must(row, `${identifier} to be seeded`).userId);
}

beforeAll(async () => {
  await database.execute(sql`truncate table users cascade`);
  for (const language of LANGUAGES) {
    await seedEdge(language);
  }
});

afterAll(async () => {
  await Promise.all([close(), entries.close(), accounts.close(), templates.close(), budgets.close()]);
});

type Row = StatementAccount | StatementGroup;

const idOf = (row: Row): string => (row.kind === 'group' ? row.group : row.account);

function located(
  sections: readonly StatementSection[],
  id: string,
): { readonly row: Row; readonly section: StatementSection } | undefined {
  for (const section of sections) {
    const row = section.rows
      .flatMap((each): Row[] => (each.kind === 'group' ? [each, ...each.accounts] : [each]))
      .find((each) => idOf(each) === id);
    if (row !== undefined) {
      return { row, section };
    }
  }
  return undefined;
}

async function check(
  userId: UserId,
  ids: ReadonlyMap<string, string>,
  expectation: Expectation,
): Promise<void> {
  const auth = { userId };
  const real = ({ id }: Ref): string => must(ids.get(id), `an id for ${id}`);
  switch (expectation.kind) {
    case 'income': {
      const result = await getIncomeStatement(auth, { from: expectation.from, to: expectation.to });
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      const { revenue, expense, netIncome } = result.value;
      const sections = [revenue, expense];
      const { accounts: named = [], groups = [], shares = [], absent = [], ungrouped = [] } = expectation;
      for (const { of, total } of [...named, ...groups]) {
        expect(located(sections, real(of))?.row.total, of.name).toBe(total);
      }
      if (expectation.revenue !== undefined) {
        expect(revenue.total).toBe(expectation.revenue);
      }
      if (expectation.expense !== undefined) {
        expect(expense.total).toBe(expectation.expense);
      }
      if (expectation.netIncome !== undefined) {
        expect(netIncome).toBe(expectation.netIncome);
      }
      if (expectation.fixedExpense !== undefined) {
        expect(expense.fixed).toBe(expectation.fixedExpense);
      }
      if (expectation.variableExpense !== undefined) {
        expect(expense.variable).toBe(expectation.variableExpense);
      }
      for (const { of, share } of shares) {
        const found = must(located(sections, real(of)), of.name);
        const actual = shareOfTotal(found.row.total, found.section.total);
        if (share === undefined) {
          expect(actual, of.name).toBeUndefined();
        } else {
          expect(actual, of.name).toBeCloseTo(share, 9);
        }
      }
      for (const of of absent) {
        expect(located(sections, real(of)), of.name).toBeUndefined();
      }
      for (const of of ungrouped) {
        const topLevel = sections.flatMap((section) => section.rows).map(idOf);
        expect(topLevel, of.name).toContain(real(of));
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
      const { accounts: named = [], groups = [], absent = [] } = expectation;
      for (const { of, total } of [...named, ...groups]) {
        expect(located(sections, real(of))?.row.total, of.name).toBe(total);
      }
      for (const of of absent) {
        expect(located(sections, real(of)), of.name).toBeUndefined();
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
        const found = must(
          result.value.months.find((each) => each.month === month),
          `the month ${month}`,
        );
        expect({
          assets: found.totalAssets,
          liabilities: found.totalLiabilities,
          netWorth: found.netWorth,
        }).toEqual(expected);
      }
      return;
    }
    case 'income-trend': {
      const { from, to, unit, total, periods } = expectation;
      const result = await getIncomeStatementTrend(auth, { from, to }, unit);
      expect(result).toEqual({ ok: true, value: { unit, total, periods, recorded: true } });
      return;
    }
    case 'templates': {
      const result = await getEntryTemplates(auth);
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      const stored = result.value;
      for (const expected of expectation.templates) {
        const found = must(
          stored.find((template) => template.title === expected.title),
          `the frequent entry ${expected.title}`,
        );
        expect(
          {
            memo: found.memo,
            lines: found.lines.map(({ account, side, amount }) => ({
              account,
              side,
              amount: amount === null ? null : moneyToMinorUnits(amount),
            })),
          },
          expected.title,
        ).toEqual({
          memo: expected.memo,
          lines: expected.lines.map(({ account, side, amount }) => ({
            account: account === null ? null : real(account),
            side,
            amount,
          })),
        });
      }
      if (expectation.listed !== undefined) {
        expect(stored.map(({ title }) => title)).toEqual(expectation.templates.map(({ title }) => title));
        expect(stored).toHaveLength(expectation.listed);
      }
      if (expectation.refusesAnother === true) {
        const [first] = expectation.templates;
        const refused = await addEntryTemplate(auth, {
          title: 'One too many',
          memo: '',
          lines: must(first, 'a template').lines.map(({ account, side, amount }) => ({
            account: real(must(account ?? undefined, 'an Account')),
            side,
            amount: amount === null ? null : must(moneyOf(amount), 'an amount'),
          })),
          repeat: null,
        });
        expect(!refused.ok && refused.error.code).toBe('LIMIT_REACHED');
        const after = await getEntryTemplates(auth);
        expect(after.ok && after.value).toHaveLength(expectation.listed ?? stored.length);
      }
      return;
    }
    case 'recurring': {
      const result = await getEntryTemplates(auth);
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      for (const { title, day, due } of expectation.rows) {
        const found = must(
          result.value.find((template) => template.title === title),
          `the Recurring entry ${title}`,
        );
        const shown = shownOccurrence(must(found.repeat ?? undefined, `a rule of ${title}`), found.latestEntryDay);
        expect(shown.ok && shown.value, title).toBe(day);
        expect(shown.ok && shown.value <= expectation.on, title).toBe(due);
      }
      return;
    }
    case 'budget': {
      const result = await getBudgetReport(auth, { from: expectation.from, to: expectation.to });
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      const { revenue, expense, netIncome } = result.value;
      const rows: readonly BudgetAccountRow[] = [...revenue.rows, ...expense.rows].flatMap((row) =>
        row.kind === 'group' ? row.accounts : [row],
      );
      const shown = ({ budget, actual }: { budget: number; actual: number }, of: typeof netIncome) => ({
        budget,
        actual,
        percentage: percentageOf(of),
      });
      for (const { of, budget, actual, percentage } of expectation.accounts ?? []) {
        const row = must(
          rows.find((each) => each.account === real(of)),
          of.name,
        );
        expect(shown(row, row), of.name).toEqual({ budget, actual, percentage });
      }
      for (const [expected, found] of [
        [expectation.revenue, revenue],
        [expectation.expense, expense],
        [expectation.netIncome, netIncome],
      ] as const) {
        if (expected !== undefined) {
          expect(shown(found, found)).toEqual(expected);
        }
      }
      if (expectation.plannedExpense !== undefined) {
        expect(expense.budget).toBe(expectation.plannedExpense);
      }
      if (expectation.unbudgetedMonths !== undefined) {
        expect(result.value.unbudgetedMonths).toEqual(expectation.unbudgetedMonths);
      }
      for (const of of expectation.absent ?? []) {
        expect(
          rows.map((row) => row.account),
          of.name,
        ).not.toContain(real(of));
      }
      return;
    }
    case 'account-trend': {
      const { account, from, to, title, figure, days, change, balance } = expectation;
      const result = await getAccountTrend(auth, {
        from,
        to,
        account: real(account),
        ...(title === undefined ? {} : { title }),
      });
      const trend = must(result.ok ? result.value : undefined, `the Account trend of ${account.name}`);
      if ('undrawn' in trend) {
        throw new Error(`The Account trend of ${account.name} is undrawn: ${trend.undrawn}`);
      }
      expect(trend.figure).toBe(figure);
      expect(trend.days.map(({ day, amount }) => [day, moneyToMinorUnits(amount)])).toEqual(Object.entries(days));
      expect(moneyToMinorUnits(trend.change)).toBe(change);
      expect(trend.figure === 'balance' ? moneyToMinorUnits(trend.balance) : undefined).toBe(balance);
      return;
    }
    case 'search': {
      const { kind: _kind, entries: expected, account, ...criteria } = expectation;
      const result = await searchEntries(auth, {
        ...criteria,
        ...(account === undefined ? {} : { account: real(account) }),
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(
          result.value.map((entry) => ({ date: entry.entryDate, title: entry.title, total: entry.total })),
        ).toEqual(expected);
      }
    }
  }
}

describe.each(EDGES)('the expected results of the Edge Cases catalog in $language', ({ cases }) => {
  it.each(cases.map((each) => [each.id, each] as const))('%s', async (_id, each) => {
    const userId = await seededUser(each.seedUser);
    const ids = must(stored.get(each.seedUser), `ids of ${each.seedUser}`);

    for (const expectation of each.expected) {
      await check(userId, ids, expectation);
    }
  });
});

describe('seeding the Edge Cases Scenario', () => {
  it('seeds exactly the Seed Users the catalogs name', async () => {
    const subjects = await database.select({ subject: schema.identities.providerSubject }).from(schema.identities);

    expect(new Set(subjects.map(({ subject }) => subject))).toEqual(
      new Set(EDGES.flatMap(({ cases }) => cases.map((each) => each.seedUser))),
    );
  });

  it('stores the Reversal of every deleted Entry and Correction against the Entry it reverses, on its day', async () => {
    const result = await database.execute<{ reversals: number; sameDay: number }>(sql`
      select count(*)::int as reversals,
             count(*) filter (where e.entry_date = o.entry_date)::int as "sameDay"
      from entries e join entries o on o.id = e.reverses_entry_id
    `);

    expect(result.rows).toEqual([{ reversals: 27, sameDay: 27 }]);
  });

  it('stores each Correction with its replacement created with its Reversal and keeping the Entered at of the Entry reversed', async () => {
    for (const { language, parts } of EDGES) {
      const shared = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      );
      const identifier = `seed-edge-${language}`;
      const ids = must(stored.get(identifier), `ids of ${identifier}`);
      const idOf = (id: EntryId): string => must(ids.get(id), `a stored id for ${id}`);
      const rows = await database
        .select({
          id: schema.entries.id,
          reverses: schema.entries.reversesEntryId,
          createdAt: schema.entries.createdAt,
          enteredAt: schema.entries.enteredAt,
        })
        .from(schema.entries)
        .where(eq(schema.entries.userId, await seededUser(identifier)));
      const row = (id: string) => must(rows.find((each) => each.id === id), `the stored Entry ${id}`);

      expect(shared.corrections).toHaveLength(7);
      for (const { reversal, replacement } of shared.corrections) {
        const reversing = row(idOf(reversal));
        const replacing = row(idOf(replacement));
        if (reversing.reverses === null) {
          throw new Error(`Entry ${reversal} reverses nothing`);
        }
        const reversed = row(reversing.reverses);

        expect(replacing.createdAt).toEqual(reversing.createdAt);
        expect(replacing.createdAt.getTime()).toBeGreaterThan(reversed.createdAt.getTime());
        expect(replacing.enteredAt).toEqual(reversed.enteredAt);
      }
    }
  });

  it('stores the Entered at and created at the books give, so a Correction keeps that of its first Entry', async () => {
    for (const { language, parts } of EDGES) {
      const { books } = must(
        parts.find((each) => each.part === undefined),
        'the shared books',
      );
      const userId = await seededUser(`seed-edge-${language}`);
      const rows = await database
        .select({
          date: schema.entries.entryDate,
          title: schema.entries.title,
          enteredAt: schema.entries.enteredAt,
          createdAt: schema.entries.createdAt,
        })
        .from(schema.entries)
        .where(eq(schema.entries.userId, userId));
      const key = (date: string, title: string, enteredAt: Date, createdAt: Date): string =>
        `${date}|${title}|${enteredAt.toISOString()}|${createdAt.toISOString()}`;

      expect(rows.map((row) => key(row.date, row.title, row.enteredAt, row.createdAt)).toSorted()).toEqual(
        books.entries
          .map((entry) => key(entry.entryDate, entry.title, entry.enteredAt, entry.createdAt))
          .toSorted(),
      );
    }
  });

  it('writes nothing when rerun with the same parameters', async () => {
    const before = await database.execute(sql`select count(*)::int as entries from entries`);

    const outcomes = [];
    for (const request of requestsOf(['edge', '--date', REFERENCE_DATE])) {
      const report = await runSeed(request, dependencies);
      outcomes.push(report.ok && report.value.outcome);
    }

    expect(outcomes).toEqual(['exists', 'exists', 'exists', 'exists', 'exists', 'exists', 'exists', 'exists']);
    expect((await database.execute(sql`select count(*)::int as entries from entries`)).rows).toEqual(before.rows);
  });

  it('stops on different parameters and resets every Seed User of the Scenario when asked', async () => {
    for (const request of requestsOf(['edge', '--date', REFERENCE_DATE, '--seed', '2'])) {
      const report = await runSeed(request, dependencies);
      expect(!report.ok && report.error.code).toBe('CONFLICT');
    }

    const outcomes = [];
    for (const request of requestsOf(['edge', '--date', REFERENCE_DATE, '--seed', '2', '--reset'])) {
      const report = await runSeed(request, dependencies);
      outcomes.push(report.ok && report.value.outcome);
    }

    expect(outcomes).toEqual(['reset', 'reset', 'reset', 'reset', 'reset', 'reset', 'reset', 'reset']);
    const users = await database.execute<{ count: number }>(sql`select count(*)::int as count from users`);
    expect(users.rows).toEqual([{ count: 24 }]);
  });
});
