import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type DomainError, type EntryId, type Result, type UserId } from '@repo/contracts';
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
import { addMoney, money, sumMoney } from '@repo/core/money';
import { createDatabase, schema } from '@repo/db';
import { buildDenseChart } from './dense-chart';
import { generateBooks } from './generate';
import { uuidIdentifiers } from './identifiers';
import { createLogicalIds } from './logical-ids';
import { main } from './main';
import { runSeed, type SeedDependencies } from './run';
import { type SeedRequest, type StoredId } from './scenario';
import { COMPLEX_VOLUME, type Volume } from './volume';
import { ENTRIES_PER_CHUNK } from './writer';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const DENSE_SEEDING_TIMEOUT = 120_000;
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
const templates = createPostgresEntryTemplateRepository(databaseUrl, logger);

afterAll(async () => {
  await Promise.all([close(), entries.close(), accounts.close(), templates.close()]);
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

const VOLUME: Volume = { months: 24, accounts: 50, entries: ENTRIES_PER_CHUNK * 2 + 150 };

const complex = (overrides: Partial<SeedRequest> = {}): SeedRequest => ({
  scenario: 'complex',
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  reset: false,
  ...overrides,
});

const large = (overrides: Partial<SeedRequest> = {}): SeedRequest => ({
  scenario: 'large',
  seed: 1,
  referenceDate: '2026-12-04',
  language: 'en',
  reset: false,
  volume: VOLUME,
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

const totalOf = (rows: readonly StatementRow[], account: StoredId | undefined): number | undefined =>
  rowsOf(rows).find((row) => row.account === account)?.total;

async function countsOf() {
  const [users, accountRows, entryRows, lines] = await Promise.all(
    [schema.users, schema.accounts, schema.entries, schema.entryLines].map((table) =>
      database.select({ count: sql<number>`count(*)::int` }).from(table),
    ),
  );
  return {
    users: users?.[0]?.count,
    accounts: accountRows?.[0]?.count,
    entries: entryRows?.[0]?.count,
    lines: lines?.[0]?.count,
  };
}

const recordOf = async (identifier: string): Promise<string | null | undefined> => {
  const [row] = await database
    .select({ name: schema.users.name })
    .from(schema.users)
    .where(eq(schema.users.id, await seededUser(identifier)));
  return row?.name;
};

const unwrap = <Value>(result: Result<Value, DomainError>): Value => {
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.value;
};

function booksFor(request: SeedRequest) {
  const generated = generateBooks({
    scenario: request.scenario,
    version: 1,
    seed: request.seed,
    referenceDate: request.referenceDate ?? '2026-12-04',
    language: request.language,
    ...(request.volume === undefined ? {} : { volume: request.volume }),
  });
  if (!generated.ok) {
    throw new Error(generated.error.message);
  }
  return generated.value;
}

async function storedTemplates(identifier: string) {
  const listed = await templates.list(await seededUser(identifier));
  if (!listed.ok) {
    throw new Error(listed.error.message);
  }
  return listed.value;
}

describe('runSeed of the Complex Scenario', { timeout: DENSE_SEEDING_TIMEOUT }, () => {
  it('stores every template of the books in their order, naming the stored Accounts', async () => {
    const result = await runSeed(complex(), dependencies);
    const ids = result.ok && result.value.outcome === 'created' ? result.value.ids : undefined;

    const books = booksFor(complex());
    const stored = await storedTemplates('seed-complex-en');
    expect(books.templates.length).toBeGreaterThanOrEqual(3);
    expect(stored.map(({ title, memo, repeat, lines }) => ({ title, memo, repeat, lines }))).toEqual(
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
  });

  it('writes every generated Account and Entry for the Seed User', async () => {
    const result = await runSeed(complex(), dependencies);

    const books = booksFor(complex());
    expect(result.ok && result.value).toMatchObject({
      identifier: 'seed-complex-en',
      outcome: 'created',
      parameters: { scenario: 'complex', version: 6, seed: 1, referenceDate: '2026-12-04', language: 'en' },
    });
    expect(await countsOf()).toEqual({
      users: 1,
      accounts: books.starting.accounts.length + books.added.accounts.length,
      entries: books.entries.length,
      lines: books.entries.reduce((sum, entry) => sum + entry.lines.length, 0),
    });
    expect(books.entries.length).toBe(8000);
  });

  it('stores as fixed the Accounts the books mark, the starting salary among them', async () => {
    await runSeed(complex(), dependencies);

    const books = booksFor(complex());
    const marked = [...books.starting.accounts, ...books.added.accounts].filter(({ fixed }) => fixed);
    const stored = await database
      .select({ name: schema.accounts.name })
      .from(schema.accounts)
      .where(eq(schema.accounts.fixed, true));

    expect(stored.map(({ name }) => name).toSorted()).toEqual(marked.map(({ name }) => name).toSorted());
    expect(stored.map(({ name }) => name)).toContain('Salary');
  });

  it('reads as net worth the opening balances plus the net income of the books, loans partly repaid', async () => {
    const seeded = await runSeed(complex(), dependencies);
    const auth = { userId: await seededUser('seed-complex-en') };
    const { startsOn } = booksFor(complex());
    const { account } = unwrap(
      buildDenseChart(startsOn, 'en', createLogicalIds(), {
        months: COMPLEX_VOLUME.months,
        accounts: COMPLEX_VOLUME.accounts,
      }),
    );
    const stored = (logical: StoredId): StoredId | undefined =>
      seeded.ok && seeded.value.outcome === 'created' ? seeded.value.ids.get(logical) : undefined;

    const earned = await getIncomeStatement(auth, { from: startsOn, to: '2026-12-04' });
    const position = await getAssetsAndLiabilities(auth, '2026-12-04');

    expect(earned.ok && position.ok).toBe(true);
    if (!earned.ok || !position.ok) {
      return;
    }
    const opening = unwrap(
      sumMoney([15000, 20000, 12000, 40000, 25000, 55000, 320000, -240000, -18000].map((each) => unwrap(money(each)))),
    );
    expect(position.value.netWorth).toBe(unwrap(addMoney(opening, earned.value.netIncome)));
    expect(totalOf(position.value.liabilities.rows, stored(account.mortgage.id))).toBeGreaterThan(0);
    expect(totalOf(position.value.liabilities.rows, stored(account.mortgage.id))).toBeLessThan(240000);
    expect(totalOf(position.value.assets.rows, stored(account.home.id))).toBeGreaterThan(200000);
    expect(totalOf(position.value.assets.rows, stored(account.car.id))).toBeLessThan(28000);
    expect(totalOf(earned.value.revenue.rows, stored(account.unrealized.id))).toBeDefined();
    expect(totalOf(earned.value.expense.rows, stored(account.mortgageInterest.id))).toBeGreaterThan(0);
  });

  it('seeds the same books in Korean for the Seed User of that Language', async () => {
    const result = await runSeed(complex({ language: 'ko' }), dependencies);

    expect(result.ok && result.value.identifier).toBe('seed-complex-ko');
    expect((await countsOf()).entries).toBe(booksFor(complex({ language: 'ko' })).entries.length);
  });
});

describe('runSeed of the Large Scenario', { timeout: DENSE_SEEDING_TIMEOUT }, () => {
  it('stores no template', async () => {
    await runSeed(large(), dependencies);

    expect(await storedTemplates('seed-large-en')).toEqual([]);
  });

  it('writes the books in chunks and records the volume in the run record, last', async () => {
    const result = await runSeed(large(), dependencies);

    const books = booksFor(large());
    expect(result.ok && result.value).toMatchObject({
      identifier: 'seed-large-en',
      outcome: 'created',
      parameters: { scenario: 'large', version: 3, volume: VOLUME },
    });
    expect(books.entries).toHaveLength(VOLUME.entries);
    expect(VOLUME.entries).toBeGreaterThan(ENTRIES_PER_CHUNK * 2);
    expect(await countsOf()).toEqual({
      users: 1,
      accounts: VOLUME.accounts,
      entries: VOLUME.entries,
      lines: books.entries.reduce((sum, entry) => sum + entry.lines.length, 0),
    });
    expect(JSON.parse((await recordOf('seed-large-en')) ?? 'null')).toMatchObject({
      scenario: 'large',
      volume: VOLUME,
    });
  });

  it('commits each chunk and leaves an interrupted run reported as incomplete, with no run record', async () => {
    const issued: EntryId[] = [];
    const interrupted = await runSeed(large(), {
      ...dependencies,
      identifiers: {
        ...uuidIdentifiers,
        newEntryId: () => {
          const id =
            issued.length === ENTRIES_PER_CHUNK * 2 + 5
              ? (issued[0] ?? uuidIdentifiers.newEntryId())
              : uuidIdentifiers.newEntryId();
          issued.push(id);
          return id;
        },
      },
    });

    expect(!interrupted.ok && interrupted.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    const written = await countsOf();
    expect(written.users).toBe(1);
    expect(written.entries).toBe(ENTRIES_PER_CHUNK * 2);
    expect(await recordOf('seed-large-en')).toBeNull();

    const rerun = await runSeed(large(), dependencies);

    expect(!rerun.ok && rerun.error.message).toContain('is incomplete: it has no run record');
    expect((await countsOf()).entries).toBe(ENTRIES_PER_CHUNK * 2);

    const reset = await runSeed(large({ reset: true }), dependencies);

    expect(reset.ok && reset.value.outcome).toBe('reset');
    expect((await countsOf()).entries).toBe(VOLUME.entries);
    expect(await recordOf('seed-large-en')).not.toBeNull();
  });

  it('writes nothing for identical parameters, and reports a different volume value by value', async () => {
    await runSeed(large(), dependencies);
    const counts = await countsOf();

    const again = await runSeed(large(), dependencies);
    const other = await runSeed(large({ volume: { ...VOLUME, accounts: VOLUME.accounts + 1 } }), dependencies);

    expect(again.ok && again.value.outcome).toBe('exists');
    expect(!other.ok && other.error.message).toContain(
      `accounts: stored ${String(VOLUME.accounts)}, requested ${String(VOLUME.accounts + 1)}`,
    );
    expect(await countsOf()).toEqual(counts);
  });

  it('resets a Large Seed User to another volume', async () => {
    await runSeed(large(), dependencies);
    const other = { ...VOLUME, entries: VOLUME.entries - 100 };

    const reset = await runSeed(large({ volume: other, reset: true }), dependencies);

    expect(reset.ok && reset.value.outcome).toBe('reset');
    expect((await countsOf()).entries).toBe(other.entries);
  });

  it('refuses a volume the generator cannot honour, and writes nothing', async () => {
    const result = await runSeed(large({ volume: { months: 24, accounts: 50, entries: 100 } }), dependencies);

    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(await countsOf()).toEqual({ users: 0, accounts: 0, entries: 0, lines: 0 });
  });

  it('refuses a Large run on the Preview host before any write', async () => {
    const result = await runSeed(large(), {
      ...dependencies,
      databaseUrl: 'postgresql://u:p@ep-preview-9.aws.neon.tech/credebi',
      previewHosts: ['ep-preview-9.aws.neon.tech'],
    });

    expect(!result.ok && result.error.message).toContain('large is never seeded on the Preview database');
    expect(await countsOf()).toEqual({ users: 0, accounts: 0, entries: 0, lines: 0 });
  });
});

describe('main with the Complex and Large Scenarios', { timeout: DENSE_SEEDING_TIMEOUT }, () => {
  const capture = () => {
    const out: string[] = [];
    const error: string[] = [];
    return {
      out,
      error,
      streams: { out: (line: string) => out.push(line), error: (line: string) => error.push(line) },
    };
  };

  it('seeds a Large Seed User from the months, Accounts and Entries on the command line and prints them', async () => {
    const { streams, out } = capture();

    const code = await main(
      ['large', '--months', '24', '--accounts', '50', '--entries', '800', '--date', '2026-12-04'],
      { DATABASE_URL: databaseUrl },
      streams,
    );

    expect(code).toBe(0);
    expect(out.join('\n')).toContain('Volume: 24 months, 50 Accounts, 800 Entries');
    expect(out.join('\n')).toContain('Created Seed User seed-large-en.');
    expect((await countsOf()).entries).toBe(800);
  });

  it('seeds Complex but never Large for all', async () => {
    const { streams, out } = capture();

    const code = await main(['all', '--date', '2026-12-04'], { DATABASE_URL: databaseUrl }, streams);

    expect(code).toBe(0);
    const text = out.join('\n');
    for (const language of ['en', 'ko', 'ja']) {
      expect(text).toContain(`Created Seed User seed-complex-${language}.`);
      expect(text).not.toContain(`seed-large-${language}`);
      expect(await recordOf(`seed-complex-${language}`)).not.toBeNull();
    }
    const stored = await database.select({ subject: schema.identities.providerSubject }).from(schema.identities);
    expect(stored.filter(({ subject }) => subject.startsWith('seed-large'))).toEqual([]);
  });

  it('prints the usage and writes nothing for a volume given to another Scenario', async () => {
    const { streams, error } = capture();

    const code = await main(['complex', '--entries', '900'], { DATABASE_URL: databaseUrl }, streams);

    expect(code).toBe(2);
    expect(error.join('\n')).toContain('Usage');
    expect(await countsOf()).toEqual({ users: 0, accounts: 0, entries: 0, lines: 0 });
  });
});
