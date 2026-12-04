import { eq, sql } from 'drizzle-orm';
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
const logger: Logger = {
  error: (fields) => {
    logged.push(fields);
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
    .where(eq(schema.identities.providerSubject, identifier));
  return row?.user;
}

describe('runSeed of the Empty Scenario', () => {
  it('creates the Seed User with a Test identity, a test.invalid email and the run record last in its name', async () => {
    const result = await runSeed(request({ seed: 7, referenceDate: '2026-02-28' }), dependencies);

    expect(result).toEqual({
      ok: true,
      value: {
        parameters: {
          scenario: 'empty',
          version: 1,
          seed: 7,
          referenceDate: '2026-02-28',
          language: 'en',
        },
        identifier: 'seed-empty-en',
        outcome: 'created',
      },
    });
    const user = await seedUserOf('seed-empty-en');
    expect(user?.email).toBe('seed-empty-en@test.invalid');
    expect(JSON.parse(user?.name ?? 'null')).toEqual({
      scenario: 'empty',
      version: 1,
      seed: 7,
      referenceDate: '2026-02-28',
      language: 'en',
    });
    const identities = await database.select().from(schema.identities);
    expect(identities).toEqual([
      { provider: 'test', providerSubject: 'seed-empty-en', userId: user?.id },
    ]);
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

  it('writes nothing for a Seed User that already exists, and says it exists', async () => {
    await runSeed(request({ seed: 1 }), dependencies);
    const before = await seedUserOf('seed-empty-en');
    const counts = await rowCounts();

    const again = await runSeed(request({ seed: 2 }), dependencies);

    expect(again.ok && again.value.outcome).toBe('exists');
    expect(await seedUserOf('seed-empty-en')).toEqual(before);
    expect(await rowCounts()).toEqual(counts);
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
    expect(text).toContain('Scenario: empty (version 1)');
    expect(text).toContain('Seed: 9');
    expect(text).toContain('Reference date: 2026-03-01');
    expect(text).toContain('Language: ja');
    expect(text).toContain('Created Seed User seed-empty-ja.');
    expect(await seedUserOf('seed-empty-ja')).toBeDefined();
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
