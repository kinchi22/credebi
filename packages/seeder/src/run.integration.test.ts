import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type Language, type UserId } from '@repo/contracts';
import { createTestSignIn, createResolveSession } from '@repo/core/auth';
import { type LogFields, type Logger } from '@repo/core/logging';
import {
  createPostgresSessionRepository,
  createPostgresSettingsRepository,
  createPostgresUserRepository,
  hashSessionToken,
  newSessionToken,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { en } from '../../../apps/web/messages/en';
import { ja } from '../../../apps/web/messages/ja';
import { ko } from '../../../apps/web/messages/ko';
import { uuidIdentifiers } from './identifiers';
import { main } from './main';
import { runSeed, type SeedDependencies } from './run';
import { type SeedRequest } from './scenario';

const databaseUrl = process.env['TEST_DATABASE_URL'];
if (databaseUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const NOW = new Date('2026-12-04T10:00:00.000Z');
const logged: LogFields[] = [];
const informed: LogFields[] = [];
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
  },
  warn: (fields) => {
    logged.push(fields);
  },
  info: (fields) => {
    informed.push(fields);
  },
};

const { database, close } = createDatabase(databaseUrl);
const sessions = createPostgresSessionRepository(databaseUrl, logger);
const settings = createPostgresSettingsRepository(databaseUrl, logger);
const users = createPostgresUserRepository(databaseUrl, logger);

afterAll(async () => {
  await Promise.all([close(), sessions.close(), settings.close(), users.close()]);
});

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  logged.length = 0;
  informed.length = 0;
});

const dependencies: SeedDependencies = {
  databaseUrl,
  logger,
  identifiers: uuidIdentifiers,
  now: () => NOW,
};

const request = (overrides: Partial<SeedRequest> = {}): SeedRequest => ({
  scenario: 'empty',
  seed: 1,
  referenceDate: undefined,
  language: 'en',
  reset: false,
  ...overrides,
});

const COPY = { en, ko, ja };

async function rowCounts(): Promise<readonly number[]> {
  const counted = await Promise.all(
    [
      schema.users,
      schema.identities,
      schema.userSettings,
      schema.accountGroups,
      schema.accounts,
      schema.sessions,
    ].map((table) => database.select({ count: sql<number>`count(*)::int` }).from(table)),
  );
  return counted.map(([row]) => row?.count ?? -1);
}

async function seedUserOf(identifier: string) {
  const [row] = await database
    .select({ user: schema.users })
    .from(schema.identities)
    .innerJoin(schema.users, eq(schema.users.id, schema.identities.userId))
    .where(and(eq(schema.identities.provider, 'test'), eq(schema.identities.providerSubject, identifier)));
  return row?.user;
}

describe('runSeed of the Empty Scenario', () => {
  it('creates the Seed User with a Test identity, a test.invalid email and the run record last in its name', async () => {
    const result = await runSeed(request({ seed: 7, referenceDate: '2026-02-28' }), dependencies);

    const accountRows = await database.select({ id: schema.accounts.id }).from(schema.accounts);
    const groupRows = await database
      .select({ id: schema.accountGroups.id })
      .from(schema.accountGroups);

    expect(result.ok && { ...result.value, ids: [...(result.value.outcome === 'exists' ? [] : result.value.ids.values())].toSorted() }).toEqual({
      ids: [...accountRows, ...groupRows].map(({ id }) => id).toSorted(),
      parameters: {
        scenario: 'empty',
        version: 2,
        seed: 7,
        referenceDate: '2026-02-28',
        language: 'en',
      },
      identifier: 'seed-empty-en',
      outcome: 'created',
    });
    const user = await seedUserOf('seed-empty-en');
    expect(user?.email).toBe('seed-empty-en@test.invalid');
    expect(JSON.parse(user?.name ?? 'null')).toEqual({
      scenario: 'empty',
      version: 2,
      seed: 7,
      referenceDate: '2026-02-28',
      language: 'en',
    });
    const identities = await database.select().from(schema.identities);
    expect(identities).toEqual([
      { provider: 'test', providerSubject: 'seed-empty-en', userId: user?.id },
    ]);
  });

  it('stores no frequent entry', async () => {
    await runSeed(request(), dependencies);

    expect((await everyRowCount())['templates']).toBe(0);
  });

  it('takes today as the reference date when none is given, and starts the Accounts on it', async () => {
    const result = await runSeed(request(), dependencies);

    expect(result.ok && result.value.parameters.referenceDate).toBe('2026-12-04');
    const accounts = await database.select().from(schema.accounts);
    expect(accounts.length).toBeGreaterThan(0);
    expect(new Set(accounts.map(({ activeFrom }) => activeFrom))).toEqual(new Set(['2026-12-04']));
  });

  it.each(['en', 'ko', 'ja'] as const satisfies readonly Language[])(
    'gives the %s Seed User a Language Setting and starting Chart of accounts in that Language',
    async (language) => {
      await runSeed(request({ language }), dependencies);

      const user = await seedUserOf(`seed-empty-${language}`);
      const [stored] = await database
        .select()
        .from(schema.userSettings)
        .where(eq(schema.userSettings.userId, user?.id ?? ''));
      expect(stored?.language).toBe(language);
      const names = (await database.select().from(schema.accounts)).map(({ name }) => name);
      expect(names).toContain(COPY[language].startingChart.cash.name);
      expect(names).toHaveLength(8);
    },
  );

  it('gives each Language its own Seed User', async () => {
    await runSeed(request({ language: 'en' }), dependencies);
    await runSeed(request({ language: 'ko' }), dependencies);

    expect(await seedUserOf('seed-empty-en')).toBeDefined();
    expect(await seedUserOf('seed-empty-ko')).toBeDefined();
    expect((await rowCounts())[0]).toBe(2);
  });

  it('refuses a reference date that is not a day as invalid, also for a Seed User that exists', async () => {
    await runSeed(request({ referenceDate: '2026-02-28' }), dependencies);

    const result = await runSeed(request({ referenceDate: '2026-02-30' }), dependencies);

    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
  });

  it('refuses a reference date that is not a day, before any write', async () => {
    const result = await runSeed(request({ referenceDate: '2026-02-30' }), dependencies);

    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(await rowCounts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('reports a database failure instead of a Seed User it did not create', async () => {
    const result = await runSeed(request(), {
      ...dependencies,
      databaseUrl: 'postgresql://absent:absent@127.0.0.1:1/absent',
    });

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.length).toBeGreaterThan(0);
  });
});

it('writes no info line while seeding a Scenario, so no Seed User is a Registration', async () => {
  const report = await runSeed(request(), dependencies);

  expect(report.ok).toBe(true);
  expect(informed).toEqual([]);
});

async function accountOf(userId: string): Promise<string> {
  const [account] = await database
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, userId));
  return account?.id ?? '';
}

async function addEntryPair(userId: string, tag = '00'): Promise<void> {
  const accountId = await accountOf(userId);
  const original = `019b0000-0000-7000-8000-0000000001${tag}`;
  const reversal = `019b0000-0000-7000-8000-0000000002${tag}`;
  await database.insert(schema.entries).values({
    id: original,
    entryDate: '2026-12-04',
    memo: 'manual',
    createdAt: NOW,
    enteredAt: NOW,
    userId,
  });
  await database.insert(schema.entries).values({
    id: reversal,
    entryDate: '2026-12-04',
    memo: 'manual',
    createdAt: NOW,
    enteredAt: NOW,
    userId,
    reversesEntryId: original,
  });
  await database.insert(schema.entryLines).values(
    [original, reversal].flatMap((entryId) => [
      { entryId, lineNumber: 1, accountId, userId, side: 'debit', amount: 100 },
      { entryId, lineNumber: 2, accountId, userId, side: 'credit', amount: 100 },
    ]),
  );
}

async function addManualEntry(userId: string): Promise<void> {
  const accountId = await accountOf(userId);
  const id = '019b0000-0000-7000-8000-0000000000aa';
  await database.insert(schema.entries).values({
    id,
    entryDate: '2026-12-04',
    memo: 'typed by hand',
    createdAt: NOW,
    enteredAt: NOW,
    userId,
  });
  await database.insert(schema.entryLines).values([
    { entryId: id, lineNumber: 1, accountId, userId, side: 'debit', amount: 5 },
    { entryId: id, lineNumber: 2, accountId, userId, side: 'credit', amount: 5 },
  ]);
}

async function everyRowCount(): Promise<Record<string, number>> {
  const tables = {
    users: schema.users,
    identities: schema.identities,
    settings: schema.userSettings,
    groups: schema.accountGroups,
    accounts: schema.accounts,
    entries: schema.entries,
    lines: schema.entryLines,
    templates: schema.entryTemplates,
    budgets: schema.budgets,
  };
  const counted = await Promise.all(
    Object.entries(tables).map(async ([name, table]) => {
      const [row] = await database.select({ count: sql<number>`count(*)::int` }).from(table);
      return [name, row?.count ?? -1] as const;
    }),
  );
  return Object.fromEntries(counted);
}

describe('rerunning a Seed User', () => {
  it('writes nothing for identical parameters, says so, and keeps an Entry added by hand', async () => {
    await runSeed(request({ seed: 3, referenceDate: '2026-02-28' }), dependencies);
    const seeded = await seedUserOf('seed-empty-en');
    await addManualEntry(seeded?.id ?? '');
    const counts = await everyRowCount();

    const again = await runSeed(request({ seed: 3, referenceDate: '2026-02-28' }), dependencies);

    expect(again.ok && again.value.outcome).toBe('exists');
    expect(await seedUserOf('seed-empty-en')).toEqual(seeded);
    expect(await everyRowCount()).toEqual(counts);
    expect(counts['entries']).toBe(1);
  });

  it('reports each differing value and writes nothing', async () => {
    await runSeed(request({ seed: 1, referenceDate: '2026-02-28' }), dependencies);
    const seeded = await seedUserOf('seed-empty-en');
    const counts = await everyRowCount();

    const again = await runSeed(request({ seed: 2, referenceDate: '2026-03-01' }), dependencies);

    expect(!again.ok && again.error.code).toBe('CONFLICT');
    const message = !again.ok ? again.error.message : '';
    expect(message).toContain('seed: stored 1, requested 2');
    expect(message).toContain('referenceDate: stored 2026-02-28, requested 2026-03-01');
    expect(message).not.toContain('language:');
    expect(message).not.toContain('version:');
    expect(await seedUserOf('seed-empty-en')).toEqual(seeded);
    expect(await everyRowCount()).toEqual(counts);
  });

  it('reports a Seed User without a run record as incomplete and refuses it', async () => {
    await runSeed(request(), dependencies);
    await database.update(schema.users).set({ name: null });
    const counts = await everyRowCount();

    const again = await runSeed(request(), dependencies);

    expect(!again.ok && again.error.code).toBe('CONFLICT');
    expect(!again.ok && again.error.message).toContain('incomplete');
    expect(await everyRowCount()).toEqual(counts);
    expect((await seedUserOf('seed-empty-en'))?.name).toBeNull();
  });

  it.each([
    ['not JSON', 'nope'],
    ['not an object', '7'],
    ['another Scenario', '{"scenario":"atypical","version":1,"seed":1,"referenceDate":"2026-01-01","language":"en"}'],
    ['a missing version', '{"scenario":"empty","seed":1,"referenceDate":"2026-01-01","language":"en"}'],
    ['a fractional seed', '{"scenario":"empty","version":1,"seed":1.5,"referenceDate":"2026-01-01","language":"en"}'],
    ['a missing date', '{"scenario":"empty","version":1,"seed":1,"language":"en"}'],
    ['an unknown Language', '{"scenario":"empty","version":1,"seed":1,"referenceDate":"2026-01-01","language":"fr"}'],
  ])('refuses a run record that is %s as incomplete', async (_name, name) => {
    await runSeed(request(), dependencies);
    await database.update(schema.users).set({ name });

    const again = await runSeed(request(), dependencies);

    expect(!again.ok && again.error.message).toContain('incomplete');
  });

  it('uses the stored reference date when none is given, and today on the first run', async () => {
    const first = await runSeed(request({ referenceDate: '2026-02-28' }), dependencies);
    const later = await runSeed(request(), {
      ...dependencies,
      now: () => new Date('2027-01-01T00:00:00Z'),
    });
    await database.execute(sql`truncate table users cascade`);
    const today = await runSeed(request(), dependencies);

    expect(first.ok && first.value.parameters.referenceDate).toBe('2026-02-28');
    expect(later.ok && later.value.outcome).toBe('exists');
    expect(later.ok && later.value.parameters.referenceDate).toBe('2026-02-28');
    expect(today.ok && today.value.parameters.referenceDate).toBe('2026-12-04');
  });
});

describe('resetting a Seed User', () => {
  it('seeds it again in its seeded state, dropping what was added, with the new parameters', async () => {
    await runSeed(request({ seed: 1, referenceDate: '2026-02-28' }), dependencies);
    const before = await seedUserOf('seed-empty-en');
    await addEntryPair(before?.id ?? '');

    const result = await runSeed(request({ seed: 2, reset: true }), dependencies);

    expect(result.ok && result.value.outcome).toBe('reset');
    expect(result.ok && result.value.parameters).toMatchObject({
      seed: 2,
      referenceDate: '2026-02-28',
    });
    const after = await seedUserOf('seed-empty-en');
    expect(after?.id).not.toBe(before?.id);
    expect(JSON.parse(after?.name ?? 'null')).toMatchObject({ seed: 2 });
    expect(await everyRowCount()).toMatchObject({
      users: 1,
      identities: 1,
      settings: 1,
      entries: 0,
      lines: 0,
      accounts: 8,
    });
  });

  it('seeds an incomplete Seed User again once it is reset', async () => {
    await runSeed(request(), dependencies);
    await database.update(schema.users).set({ name: null });

    const reset = await runSeed(request({ reset: true }), dependencies);

    expect(reset.ok && reset.value.outcome).toBe('reset');
    expect(JSON.parse((await seedUserOf('seed-empty-en'))?.name ?? 'null')).toMatchObject({
      scenario: 'empty',
    });
  });

  it('seeds a Seed User that does not exist yet, as created', async () => {
    const result = await runSeed(request({ reset: true }), dependencies);

    expect(result.ok && result.value.outcome).toBe('created');
  });

  it('leaves a test User without the seed prefix, a Google User and an Identity-less User with all their data', async () => {
    const others: readonly {
      id: string;
      provider: string | undefined;
      subject: string | undefined;
    }[] = [
      { id: '019b0000-0000-7000-8000-0000000000b1', provider: 'test', subject: 'seed' },
      { id: '019b0000-0000-7000-8000-0000000000b2', provider: 'google', subject: 'seed-empty-en' },
      { id: '019b0000-0000-7000-8000-0000000000b3', provider: 'test', subject: 'e2e-seed-empty-en' },
      { id: '019b0000-0000-7000-8000-0000000000b4', provider: undefined, subject: undefined },
    ];
    for (const [index, other] of others.entries()) {
      await database.insert(schema.users).values({
        id: other.id,
        email: `other-${String(index)}@example.com`,
        name: null,
        createdAt: NOW,
      });
      if (other.provider !== undefined) {
        await database.insert(schema.identities).values({
          provider: other.provider,
          providerSubject: other.subject ?? '',
          userId: other.id,
        });
      }
      await database.insert(schema.accounts).values({
        id: `019b0000-0000-7000-8000-0000000001a${String(index)}`,
        userId: other.id,
        accountType: 'asset',
        name: 'Cash',
        activeFrom: '2026-01-01',
      });
      await addEntryPair(other.id, String(index + 10));
    }
    await runSeed(request(), dependencies);
    const seeded = await seedUserOf('seed-empty-en');
    await addEntryPair(seeded?.id ?? '');
    const before = await database.select().from(schema.users);
    const entriesBefore = await database.select().from(schema.entries);

    await runSeed(request({ reset: true }), dependencies);

    const after = await database.select().from(schema.users);
    for (const other of others) {
      expect(after.find(({ id }) => id === other.id)).toEqual(
        before.find(({ id }) => id === other.id),
      );
    }
    const accounts = await database.select().from(schema.accounts);
    expect(accounts.filter(({ userId }) => others.some(({ id }) => id === userId))).toHaveLength(4);
    const entriesAfter = await database.select().from(schema.entries);
    expect(entriesAfter.filter(({ userId }) => userId !== seeded?.id)).toEqual(
      entriesBefore.filter(({ userId }) => userId !== seeded?.id),
    );
    expect(entriesAfter.some(({ userId }) => userId === seeded?.id)).toBe(false);
    expect(after).toHaveLength(5);
  });

  it('leaves the Seed User as it was when the seeding fails after the delete', async () => {
    await runSeed(request({ referenceDate: '2026-02-28' }), dependencies);
    const before = await seedUserOf('seed-empty-en');
    const counts = await everyRowCount();

    const result = await runSeed(request({ reset: true }), {
      ...dependencies,
      identifiers: {
        ...uuidIdentifiers,
        newAccountId: () => {
          throw new Error('no more ids');
        },
      },
    });

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await seedUserOf('seed-empty-en')).toEqual(before);
    expect(await everyRowCount()).toEqual(counts);
  });
});

describe('the target guard', () => {
  const NOTHING = [0, 0, 0, 0, 0, 0];
  const withQuery = (query: string): string =>
    `${databaseUrl}${databaseUrl.includes('?') ? '&' : '?'}${query}`;

  it.each([
    ['a host named in the query', withQuery('host=localhost')],
    ['an address named in the query', withQuery('hostaddr=127.0.0.1')],
    ['a Neon host that is not the Preview database', 'postgresql://u:p@ep-any.ap-southeast-1.aws.neon.tech/credebi'],
    ['a host that is only loopback by prefix', 'postgresql://u:p@localhost.example.com/credebi'],
  ])('writes no row when it refuses %s', async (_name, refusedUrl) => {
    const result = await runSeed(request(), { ...dependencies, databaseUrl: refusedUrl });

    expect(!result.ok && result.error.message).toContain('The seeder refuses this database');
    expect(await rowCounts()).toEqual(NOTHING);
  });

  it('decides on the host alone, whatever NODE_ENV says', async () => {
    const before = process.env['NODE_ENV'];
    const refusals = [];
    for (const environment of ['development', 'production', 'test']) {
      process.env['NODE_ENV'] = environment;
      refusals.push(
        await runSeed(request(), {
          ...dependencies,
          databaseUrl: withQuery('host=localhost'),
        }),
      );
    }
    const rowsWhileRefused = await rowCounts();
    process.env['NODE_ENV'] = 'production';
    const accepted = await runSeed(request(), dependencies);
    if (before === undefined) {
      delete process.env['NODE_ENV'];
    } else {
      process.env['NODE_ENV'] = before;
    }

    expect(refusals.map(({ ok }) => ok)).toEqual([false, false, false]);
    expect(rowsWhileRefused).toEqual(NOTHING);
    expect(accepted.ok).toBe(true);
  });
});

describe('signing in as a Seed User', () => {
  const signIn = createTestSignIn({
    users,
    sessions,
    settings,
    startingChartCopy: (language) => COPY[language].startingChart,
    ...uuidIdentifiers,
    newSessionToken,
    hashSessionToken,
    logger,
    now: () => NOW,
  });
  const resolveSession = createResolveSession({ sessions, hashSessionToken, now: () => NOW });

  it('resolves the identifier to the Seed User, in its Language, with the run record kept', async () => {
    await runSeed(request({ language: 'ko', seed: 5 }), dependencies);
    const seeded = await seedUserOf('seed-empty-ko');
    const countsBefore = await rowCounts();

    const issued = await signIn('seed-empty-ko', 'en');

    expect(issued.ok && issued.value.language).toBe('ko');
    const context = issued.ok ? await resolveSession(issued.value.token) : undefined;
    expect(context?.ok && context.value).toEqual({ userId: seeded?.id as UserId });
    const after = await seedUserOf('seed-empty-ko');
    expect(after).toEqual(seeded);
    expect(JSON.parse(after?.name ?? 'null')).toMatchObject({ seed: 5, language: 'ko' });
    const countsAfter = await rowCounts();
    expect(countsAfter.slice(0, 5)).toEqual(countsBefore.slice(0, 5));
    expect(countsAfter[5]).toBe(1);
  });
});

describe('main', () => {
  const capture = () => {
    const out: string[] = [];
    const error: string[] = [];
    return {
      out,
      error,
      streams: {
        out: (line: string) => out.push(line),
        error: (line: string) => error.push(line),
      },
    };
  };

  it('seeds the Seed User and prints the resolved values and the outcome', async () => {
    const { streams, out } = capture();

    const code = await main(
      ['empty', '--seed', '9', '--date', '2026-03-01', '--locale', 'ja'],
      { DATABASE_URL: databaseUrl },
      streams,
    );

    expect(code).toBe(0);
    const text = out.join('\n');
    expect(text).toContain('Scenario: empty (version 2)');
    expect(text).toContain('Seed: 9');
    expect(text).toContain('Reference date: 2026-03-01');
    expect(text).toContain('Language: ja');
    expect(text).toContain('Created Seed User seed-empty-ja.');
    expect(await seedUserOf('seed-empty-ja')).toBeDefined();
  });

  it('seeds every Scenario in every Language for all and reports each outcome', async () => {
    const { streams, out } = capture();

    const code = await main(['all', '--date', '2026-03-01'], { DATABASE_URL: databaseUrl }, streams);

    expect(code).toBe(0);
    const text = out.join('\n');
    for (const language of ['en', 'ko', 'ja']) {
      expect(text).toContain(`Created Seed User seed-empty-${language}.`);
      expect(await seedUserOf(`seed-empty-${language}`)).toBeDefined();
    }
  });

  it('reports every Seed User of all, and exits 1 when one of them is refused', async () => {
    await main(['empty', '--locale', 'ko', '--seed', '5'], { DATABASE_URL: databaseUrl }, capture().streams);
    const { streams, out, error } = capture();

    const code = await main(['all'], { DATABASE_URL: databaseUrl }, streams);

    expect(code).toBe(1);
    expect(error.join('\n')).toContain('seed-empty-ko');
    expect(error.join('\n')).toContain('seed: stored 5, requested 1');
    expect(out.join('\n')).toContain('Created Seed User seed-empty-en.');
    expect(out.join('\n')).toContain('Created Seed User seed-empty-ja.');
  });

  it('exits 2 and writes nothing for arguments it cannot read', async () => {
    const { streams, error } = capture();

    const code = await main(['nope'], { DATABASE_URL: databaseUrl }, streams);

    expect(code).toBe(2);
    expect(error.join('\n')).toContain('Usage');
    expect(await rowCounts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it.each([undefined, ''])('exits 2 when DATABASE_URL is %j', async (value) => {
    const { streams, error } = capture();

    const code = await main(['empty'], { DATABASE_URL: value }, streams);

    expect(code).toBe(2);
    expect(error.join('\n')).toContain('DATABASE_URL is not set');
    expect(await rowCounts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('exits 1, prints the refusal and prints no outcome for a database it refuses', async () => {
    const { streams, error, out } = capture();

    const code = await main(
      ['empty'],
      { DATABASE_URL: 'postgresql://u:p@ep-prod-9.aws.neon.tech/credebi' },
      streams,
    );

    expect(code).toBe(1);
    expect(error.join('\n')).toContain('The seeder refuses this database');
    expect(out).toEqual([]);
    expect(await rowCounts()).toEqual([0, 0, 0, 0, 0, 0]);
  });
});
