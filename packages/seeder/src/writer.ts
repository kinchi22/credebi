import { eq } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type DomainError,
  type Result,
  type UserId,
} from '@repo/contracts';
import { type PostgresExecutor } from '@repo/core/server';
import { schema } from '@repo/db';
import { type LogicalBooks } from './books';
import { type Identifiers } from './identifiers';

export const ENTRIES_PER_CHUNK = 400;

const chunksOf = <Item>(items: readonly Item[], size: number): Item[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const missing = (what: string): Result<never, DomainError> =>
  err(
    domainError(
      'CONFLICT',
      `The Seed User's starting Chart of accounts does not hold ${what}, so the books cannot be attached to it.`,
    ),
  );

export async function writeBooks(
  transaction: PostgresExecutor,
  userId: UserId,
  books: LogicalBooks,
  identifiers: Identifiers,
): Promise<Result<void, DomainError>> {
  if (books.added.groups.length === 0 && books.added.accounts.length === 0 && books.entries.length === 0) {
    return ok(undefined);
  }

  const storedGroups = await transaction
    .select()
    .from(schema.accountGroups)
    .where(eq(schema.accountGroups.userId, userId));
  const storedAccounts = await transaction
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, userId));

  const groupIds = new Map<AccountGroupId, string>();
  for (const group of books.starting.groups) {
    const stored = storedGroups.find(
      ({ accountType, name }) => accountType === group.accountType && name === group.name,
    );
    if (stored === undefined) {
      return missing(`the Account group "${group.name}"`);
    }
    groupIds.set(group.id, stored.id);
  }
  const accountIds = new Map<AccountId, string>();
  for (const account of books.starting.accounts) {
    const stored = storedAccounts.find(
      ({ accountType, name }) => accountType === account.accountType && name === account.name,
    );
    if (stored === undefined) {
      return missing(`the Account "${account.name}"`);
    }
    accountIds.set(account.id, stored.id);
  }

  const known = new Set<string>([
    ...books.starting.accounts.map(({ id }) => id),
    ...books.added.accounts.map(({ id }) => id),
  ]);
  const unknown = books.entries.flatMap(({ lines }) => lines).find(({ account }) => !known.has(account));
  if (unknown !== undefined) {
    return err(domainError('INVALID_INPUT', `An Entry names Account ${unknown.account}, which the books do not hold.`));
  }

  if (books.added.groups.length > 0) {
    await transaction.insert(schema.accountGroups).values(
      books.added.groups.map((group) => {
        const id = identifiers.newAccountGroupId();
        groupIds.set(group.id, id);
        return {
          id,
          userId,
          accountType: group.accountType,
          name: group.name,
          description: group.description,
          position: group.position,
          collapsed: group.collapsed,
        };
      }),
    );
  }
  if (books.added.accounts.length > 0) {
    await transaction.insert(schema.accounts).values(
      books.added.accounts.map((account) => {
        const id = identifiers.newAccountId();
        accountIds.set(account.id, id);
        return {
          id,
          userId,
          accountType: account.accountType,
          groupId: account.groupId === null ? null : (groupIds.get(account.groupId) ?? null),
          name: account.name,
          description: account.description,
          position: account.position,
          activeFrom: account.activeFrom,
          activeUntil: account.activeUntil,
          removedAt: null,
        };
      }),
    );
  }

  for (const chunk of chunksOf(books.entries, ENTRIES_PER_CHUNK)) {
    const rows = chunk.map((entry) => ({ entry, id: identifiers.newEntryId() }));
    await transaction.insert(schema.entries).values(
      rows.map(({ entry, id }) => ({
        id,
        userId,
        entryDate: entry.entryDate,
        title: entry.title,
        memo: entry.memo,
        createdAt: entry.createdAt,
        enteredAt: entry.enteredAt,
        reversesEntryId: null,
      })),
    );
    await transaction.insert(schema.entryLines).values(
      rows.flatMap(({ entry, id }) =>
        entry.lines.map((line, index) => ({
          entryId: id,
          lineNumber: index + 1,
          accountId: accountIds.get(line.account) ?? '',
          side: line.side,
          amount: line.amount,
        })),
      ),
    );
  }
  return ok(undefined);
}
