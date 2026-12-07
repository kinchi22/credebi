import { and, asc, eq, like } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  sideSchema,
  type DomainError,
  type Money,
  type Result,
  type Side,
} from '@repo/contracts';
import { balanceOf } from '@repo/core/entries';
import { describeError, type Logger } from '@repo/core/logging';
import { money } from '@repo/core/money';
import { createDatabase, schema } from '@repo/db';
import { SEED_SUBJECT_PREFIX } from './scenario';

export const SUMMARY_FORMAT_VERSION = 1;

export type EntryBalance = {
  readonly entry: string;
  readonly balanced: boolean;
  readonly debits: number;
  readonly credits: number;
};

export type SeedUserSummary = {
  readonly seedUser: string;
  readonly entries: readonly EntryBalance[];
};

export type BooksSummary = {
  readonly formatVersion: typeof SUMMARY_FORMAT_VERSION;
  readonly seedUsers: readonly SeedUserSummary[];
};

type Line = { readonly side: Side; readonly amount: Money };

type Gathered = {
  readonly seedUser: string;
  readonly entry: string;
  readonly lines: Line[];
};

class Unreadable extends Error {}

function lineOf(entry: string, side: string | null, amount: number | null): Line | undefined {
  if (side === null || amount === null) {
    return undefined;
  }
  const parsedSide = sideSchema.safeParse(side);
  const parsedAmount = money(amount);
  if (!parsedSide.success || !parsedAmount.ok) {
    throw new Unreadable(`Stored entry ${entry} has a line with no valid side or amount.`);
  }
  return { side: parsedSide.data, amount: parsedAmount.value };
}

function balanceOfEntry(gathered: Gathered): EntryBalance {
  const balance = balanceOf(gathered.lines);
  if (!balance.ok) {
    throw new Unreadable(`Stored entry ${gathered.entry} has totals no amount can hold.`);
  }
  return {
    entry: gathered.entry,
    balanced: balance.value.balanced,
    debits: balance.value.debits,
    credits: balance.value.credits,
  };
}

function summaryOf(gathered: readonly Gathered[]): BooksSummary {
  const bySeedUser = new Map<string, EntryBalance[]>();
  for (const each of gathered) {
    const entries = bySeedUser.get(each.seedUser) ?? [];
    entries.push(balanceOfEntry(each));
    bySeedUser.set(each.seedUser, entries);
  }
  return {
    formatVersion: SUMMARY_FORMAT_VERSION,
    seedUsers: [...bySeedUser].map(([seedUser, entries]) => ({ seedUser, entries })),
  };
}

export async function summarizeBooks(
  databaseUrl: string,
  logger: Logger,
): Promise<Result<BooksSummary, DomainError>> {
  const { database, close } = createDatabase(databaseUrl);
  try {
    const rows = await database
      .select({
        seedUser: schema.identities.providerSubject,
        entry: schema.entries.id,
        side: schema.entryLines.side,
        amount: schema.entryLines.amount,
      })
      .from(schema.entries)
      .innerJoin(schema.identities, eq(schema.identities.userId, schema.entries.userId))
      .leftJoin(
        schema.entryLines,
        and(
          eq(schema.entryLines.entryId, schema.entries.id),
          eq(schema.entryLines.userId, schema.entries.userId),
        ),
      )
      .where(
        and(
          eq(schema.identities.provider, 'test'),
          like(schema.identities.providerSubject, `${SEED_SUBJECT_PREFIX}%`),
        ),
      )
      .orderBy(
        asc(schema.identities.providerSubject),
        asc(schema.entries.id),
        asc(schema.entryLines.lineNumber),
      );
    const gathered = new Map<string, Gathered>();
    for (const row of rows) {
      const key = `${row.seedUser}/${row.entry}`;
      const each = gathered.get(key) ?? { seedUser: row.seedUser, entry: row.entry, lines: [] };
      const line = lineOf(row.entry, row.side, row.amount);
      if (line !== undefined) {
        each.lines.push(line);
      }
      gathered.set(key, each);
    }
    return ok(summaryOf([...gathered.values()]));
  } catch (error) {
    if (error instanceof Unreadable) {
      return err(domainError('DEPENDENCY_UNAVAILABLE', error.message));
    }
    logger.error(
      { event: 'seeder.summary_failed', error: describeError(error) },
      'The books could not be summarised.',
    );
    return err(domainError('DEPENDENCY_UNAVAILABLE', 'The books could not be summarised.'));
  } finally {
    await close();
  }
}
