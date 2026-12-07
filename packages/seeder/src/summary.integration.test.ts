import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { type LogFields, type Logger } from '@repo/core/logging';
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
};

const { database, close } = createDatabase(databaseUrl);

afterAll(close);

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

async function summarize(environment: Record<string, string | undefined>): Promise<Run> {
  const out: string[] = [];
  const error: string[] = [];
  const code = await summarizeMain(environment, {
    out: (line) => out.push(line),
    error: (line) => error.push(line),
  });
  return { code, out, error };
}

function summaryOf(run: Run): BooksSummary {
  expect(run.out).toHaveLength(1);
  return JSON.parse(run.out[0] ?? '') as BooksSummary;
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
});
