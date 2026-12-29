import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type UserId } from '@repo/contracts';
import {
  createGetAccountBalances,
  createGetAssetsAndLiabilities,
} from '@repo/core/entries';
import { type LogFields, type Logger } from '@repo/core/logging';
import { createPostgresAccountRepository, createPostgresEntryRepository } from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { uuidIdentifiers } from './identifiers';
import { runSeed } from './run';
import { SUMMARY_FORMAT_VERSION, type BooksSummary } from './summary';
import { summarizeMain } from './summary-main';

const configuredUrl = process.env['TEST_DATABASE_URL'];
if (configuredUrl === undefined) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Run integration tests with `pnpm test:integration`, ' +
      'which starts the Postgres container this suite needs.',
  );
}

const databaseUrl: string = configuredUrl;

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
const entryRepository = createPostgresEntryRepository(databaseUrl, logger);
const accountRepository = createPostgresAccountRepository(databaseUrl, logger);
const getAccountBalances = createGetAccountBalances({ entries: entryRepository, accounts: accountRepository });
const getAssetsAndLiabilities = createGetAssetsAndLiabilities({
  entries: entryRepository,
  accounts: accountRepository,
});

afterAll(async () => {
  await Promise.all([close(), entryRepository.close(), accountRepository.close()]);
});

const REFERENCE_DATE = '2026-01-15';

beforeEach(async () => {
  await database.execute(sql`truncate table users cascade`);
  logged.length = 0;
});

async function seedTypical(): Promise<void> {
  const seeded = await runSeed(
    { scenario: 'typical', seed: 1, referenceDate: '2026-01-15', language: 'en', reset: false },
    { databaseUrl, logger, identifiers: uuidIdentifiers, now: () => new Date('2026-01-15T00:00:00.000Z') },
  );
  expect(seeded.ok).toBe(true);
}

type Run = { readonly code: number; readonly out: string[]; readonly error: string[] };

async function summarize(
  environment: Record<string, string | undefined>,
  argv: readonly string[] = ['--date', REFERENCE_DATE],
): Promise<Run> {
  const out: string[] = [];
  const error: string[] = [];
  const code = await summarizeMain(argv, environment, {
    out: (line) => out.push(line),
    error: (line) => error.push(line),
  });
  return { code, out, error };
}

function summaryOf(run: Run): BooksSummary {
  expect(run.out).toHaveLength(1);
  return JSON.parse(run.out[0] ?? '') as BooksSummary;
}

async function seedUserId(): Promise<UserId> {
  const [identity] = await database
    .select({ userId: schema.identities.userId })
    .from(schema.identities)
    .where(eq(schema.identities.providerSubject, 'seed-typical-en'));
  if (identity === undefined) {
    throw new Error('The seeded books have no Seed User.');
  }
  return identity.userId as UserId;
}

async function firstLine(side: string) {
  const [line] = await database.select().from(schema.entryLines).where(eq(schema.entryLines.side, side)).limit(1);
  if (line === undefined) {
    throw new Error('The seeded books have no such line.');
  }
  return line;
}

describe('pnpm db:summarize', () => {
  it('summarises the books of a Seed User with every Entry Balanced', async () => {
    await seedTypical();

    const run = await summarize({ DATABASE_URL: databaseUrl });
    const summary = summaryOf(run);

    expect(run.code).toBe(0);
    expect(summary.formatVersion).toBe(SUMMARY_FORMAT_VERSION);
    expect(summary.seedUsers.map((each) => each.seedUser)).toEqual(['seed-typical-en']);
    const entries = summary.seedUsers.flatMap((each) => each.entries);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((each) => each.balanced && each.debits === each.credits && each.debits > 0)).toBe(true);
  });

  it('gives every Account its balance as the Account balances use case does, whatever its Account type', async () => {
    await seedTypical();
    const userId = await seedUserId();

    const [seedUser] = summaryOf(await summarize({ DATABASE_URL: databaseUrl })).seedUsers;

    const expected = await getAccountBalances({ userId });
    expect(expected.ok).toBe(true);
    const balances = expected.ok ? expected.value : [];
    expect(seedUser?.accounts).toEqual(balances);
    expect(new Set(balances.map((each) => each.accountType))).toEqual(
      new Set(['asset', 'liability', 'equity', 'revenue', 'expense']),
    );
    expect(balances.some((each) => each.balance !== 0)).toBe(true);
  });

  it('gives the Net worth on the reference date and on the latest day of an Entry as the use case does', async () => {
    await seedTypical();
    const userId = await seedUserId();
    const [latest] = await database
      .select({ day: sql<string>`max(${schema.entries.entryDate})` })
      .from(schema.entries);

    const [seedUser] = summaryOf(await summarize({ DATABASE_URL: databaseUrl })).seedUsers;

    const onReference = await getAssetsAndLiabilities({ userId }, REFERENCE_DATE);
    const onLatest = await getAssetsAndLiabilities({ userId }, latest?.day ?? '');
    expect(onReference.ok && onLatest.ok).toBe(true);
    expect(seedUser?.netWorthOnReferenceDate).toEqual({
      day: REFERENCE_DATE,
      amount: onReference.ok ? onReference.value.netWorth : undefined,
    });
    expect(seedUser?.netWorthOnLatestDay).toEqual({
      day: latest?.day,
      amount: onLatest.ok ? onLatest.value.netWorth : undefined,
    });
    expect((seedUser?.netWorthOnLatestDay?.day ?? '') >= REFERENCE_DATE).toBe(true);
  });

  it('takes the Net worth on the day it is asked for', async () => {
    await seedTypical();

    const [seedUser] = summaryOf(await summarize({ DATABASE_URL: databaseUrl }, ['--date', '2000-01-01'])).seedUsers;

    expect(seedUser?.netWorthOnReferenceDate).toEqual({ day: '2000-01-01', amount: 0 });
  });

  it('moves the balance of the Account a changed line names, and Net worth when that Account is an asset or a liability', async () => {
    await seedTypical();
    const before = summaryOf(await summarize({ DATABASE_URL: databaseUrl })).seedUsers[0];
    const line = await firstLine('debit');
    await database
      .update(schema.entryLines)
      .set({ amount: line.amount + 7 })
      .where(and(eq(schema.entryLines.entryId, line.entryId), eq(schema.entryLines.lineNumber, line.lineNumber)));

    const after = summaryOf(await summarize({ DATABASE_URL: databaseUrl })).seedUsers[0];

    const moved = (after?.accounts ?? []).flatMap((each, at) => {
      const was = before?.accounts[at]?.balance ?? 0;
      return each.balance === was ? [] : [{ account: each.account, by: each.balance - was }];
    });
    expect(moved).toHaveLength(1);
    expect(moved[0]?.account).toBe(line.accountId);
    expect(Math.abs(moved[0]?.by ?? 0)).toBe(7);
    expect(before?.entries).not.toEqual(after?.entries);
  });

  it('records an Entry whose debit line was changed as Unbalanced, with both totals', async () => {
    await seedTypical();
    const line = await firstLine('debit');
    await database
      .update(schema.entryLines)
      .set({ amount: line.amount + 7 })
      .where(and(eq(schema.entryLines.entryId, line.entryId), eq(schema.entryLines.lineNumber, line.lineNumber)));

    const summary = summaryOf(await summarize({ DATABASE_URL: databaseUrl }));

    const unbalanced = summary.seedUsers.flatMap((each) => each.entries).filter((each) => !each.balanced);
    expect(unbalanced).toHaveLength(1);
    expect(unbalanced[0]?.entry).toBe(line.entryId);
    expect((unbalanced[0]?.debits ?? 0) - (unbalanced[0]?.credits ?? 0)).toBe(7);
  });

  it('records an Entry left with no lines as Unbalanced', async () => {
    await seedTypical();
    const line = await firstLine('credit');
    await database.delete(schema.entryLines).where(eq(schema.entryLines.entryId, line.entryId));

    const summary = summaryOf(await summarize({ DATABASE_URL: databaseUrl }));

    expect(summary.seedUsers.flatMap((each) => each.entries).filter((each) => !each.balanced)).toEqual([
      { entry: line.entryId, balanced: false, debits: 0, credits: 0 },
    ]);
  });

  it('records a Seed User with no Entry, with no latest day', async () => {
    const empty = await runSeed(
      { scenario: 'empty', seed: 1, referenceDate: REFERENCE_DATE, language: 'en', reset: false },
      { databaseUrl, logger, identifiers: uuidIdentifiers, now: () => new Date('2026-01-15T00:00:00.000Z') },
    );
    expect(empty.ok).toBe(true);

    const [seedUser] = summaryOf(await summarize({ DATABASE_URL: databaseUrl })).seedUsers;

    expect(seedUser?.entries).toEqual([]);
    expect(seedUser?.netWorthOnReferenceDate).toEqual({ day: REFERENCE_DATE, amount: 0 });
    expect(seedUser?.netWorthOnLatestDay).toBeNull();
    expect(seedUser?.accounts.length).toBeGreaterThan(0);
    expect(seedUser?.accounts.every((each) => each.balance === 0)).toBe(true);
  });

  it('summarises books with no Entry as no Seed User at all', async () => {
    const run = await summarize({ DATABASE_URL: databaseUrl });

    expect(run.code).toBe(0);
    expect(summaryOf(run).seedUsers).toEqual([]);
  });

  it('fails with no summary when the database cannot be read', async () => {
    const run = await summarize({ DATABASE_URL: 'postgres://nobody@127.0.0.1:1/none' });

    expect(run.code).toBe(1);
    expect(run.out).toEqual([]);
    expect(run.error.join('\n')).toContain('could not be summarised');
  });

  it('fails when DATABASE_URL is not set', async () => {
    const run = await summarize({});

    expect(run.code).toBe(2);
    expect(run.out).toEqual([]);
    expect(run.error.join('\n')).toContain('DATABASE_URL');
  });

  it.each([[[]], [['--date']], [['--date', '']], [['--date', '2026-02-30']], [['--day', '2026-01-15']]])(
    'fails with no summary when the reference date is not given as a calendar day: %j',
    async (argv) => {
      const run = await summarize({ DATABASE_URL: databaseUrl }, argv);

      expect(run.code).not.toBe(0);
      expect(run.out).toEqual([]);
    },
  );
});
