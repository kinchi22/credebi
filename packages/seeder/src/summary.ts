import { and, asc, eq, like, sql } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  sideSchema,
  type DomainError,
  type Money,
  type Result,
  type Side,
  type UserId,
} from '@repo/contracts';
import { parseDay } from '@repo/core/accounts';
import {
  balanceOf,
  createGetAccountBalances,
  createGetAssetsAndLiabilities,
  type AccountBalance,
} from '@repo/core/entries';
import { describeError, type Logger } from '@repo/core/logging';
import { money } from '@repo/core/money';
import { createPostgresAccountRepository, createPostgresEntryRepository } from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { SEED_SUBJECT_PREFIX } from './scenario';

export const SUMMARY_FORMAT_VERSION = 2;

export type EntryBalance = {
  readonly entry: string;
  readonly balanced: boolean;
  readonly debits: number;
  readonly credits: number;
};

export type AccountBalanceSummary = {
  readonly account: string;
  readonly name: string;
  readonly accountType: string;
  readonly balance: number;
};

export type NetWorthOnDay = {
  readonly day: string;
  readonly amount: number;
};

export type SeedUserSummary = {
  readonly seedUser: string;
  readonly entries: readonly EntryBalance[];
  readonly accounts: readonly AccountBalanceSummary[];
  readonly netWorthOnReferenceDate: NetWorthOnDay;
  readonly netWorthOnLatestDay: NetWorthOnDay | null;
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

type SeedUserRow = { readonly userId: UserId; readonly seedUser: string };

type Books = {
  readonly getAccountBalances: ReturnType<typeof createGetAccountBalances>;
  readonly getAssetsAndLiabilities: ReturnType<typeof createGetAssetsAndLiabilities>;
};

const accountSummary = ({ account, name, accountType, balance }: AccountBalance): AccountBalanceSummary => ({
  account,
  name,
  accountType,
  balance,
});

async function netWorthOn(books: Books, userId: UserId, day: string): Promise<NetWorthOnDay> {
  const report = await books.getAssetsAndLiabilities({ userId }, day);
  if (!report.ok) {
    throw new Unreadable(report.error.message);
  }
  return { day, amount: report.value.netWorth };
}

async function seedUserSummary(
  books: Books,
  referenceDate: string,
  { userId, seedUser }: SeedUserRow,
  entries: readonly EntryBalance[],
  latestDay: string | null | undefined,
): Promise<SeedUserSummary> {
  const balances = await books.getAccountBalances({ userId });
  if (!balances.ok) {
    throw new Unreadable(balances.error.message);
  }
  return {
    seedUser,
    entries,
    accounts: balances.value.map(accountSummary),
    netWorthOnReferenceDate: await netWorthOn(books, userId, referenceDate),
    netWorthOnLatestDay:
      latestDay === null || latestDay === undefined ? null : await netWorthOn(books, userId, latestDay),
  };
}

export async function summarizeBooks(
  databaseUrl: string,
  referenceDate: string,
  logger: Logger,
): Promise<Result<BooksSummary, DomainError>> {
  const day = parseDay(referenceDate);
  if (!day.ok) {
    return day;
  }
  const { database, close } = createDatabase(databaseUrl);
  const entryRepository = createPostgresEntryRepository(databaseUrl, logger);
  const accountRepository = createPostgresAccountRepository(databaseUrl, logger);
  const books: Books = {
    getAccountBalances: createGetAccountBalances({ entries: entryRepository, accounts: accountRepository }),
    getAssetsAndLiabilities: createGetAssetsAndLiabilities({
      entries: entryRepository,
      accounts: accountRepository,
    }),
  };
  try {
    const isSeedUser = and(
      eq(schema.identities.provider, 'test'),
      like(schema.identities.providerSubject, `${SEED_SUBJECT_PREFIX}%`),
    );
    const seedUsers: SeedUserRow[] = (
      await database
        .select({ userId: schema.identities.userId, seedUser: schema.identities.providerSubject })
        .from(schema.identities)
        .where(isSeedUser)
        .orderBy(asc(schema.identities.providerSubject))
    ).map((row) => ({ userId: row.userId as UserId, seedUser: row.seedUser }));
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
      .where(isSeedUser)
      .orderBy(
        asc(schema.identities.providerSubject),
        asc(schema.entries.id),
        asc(schema.entryLines.lineNumber),
      );
    const latest = new Map(
      (
        await database
          .select({
            userId: schema.entries.userId,
            day: sql<string | null>`max(${schema.entries.entryDate})`,
          })
          .from(schema.entries)
          .groupBy(schema.entries.userId)
      ).map((row) => [row.userId, row.day]),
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
    const entriesOf = new Map<string, EntryBalance[]>();
    for (const each of gathered.values()) {
      entriesOf.set(each.seedUser, [...(entriesOf.get(each.seedUser) ?? []), balanceOfEntry(each)]);
    }
    const summaries: SeedUserSummary[] = [];
    for (const seedUser of seedUsers) {
      summaries.push(
        await seedUserSummary(
          books,
          day.value,
          seedUser,
          entriesOf.get(seedUser.seedUser) ?? [],
          latest.get(seedUser.userId),
        ),
      );
    }
    return ok({ formatVersion: SUMMARY_FORMAT_VERSION, seedUsers: summaries });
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
    await Promise.all([close(), entryRepository.close(), accountRepository.close()]);
  }
}
