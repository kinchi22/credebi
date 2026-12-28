import { and, eq, inArray } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type EntryId,
  type DomainError,
  type Result,
  type UserId,
} from '@repo/contracts';
import { type Account, type AccountGroup } from '@repo/core/accounts';
import { isReversal, type Entry } from '@repo/core/entries';
import { ENTRY_TEMPLATE_LIMIT, type EntryTemplate } from '@repo/core/entry-templates';
import { type Logger } from '@repo/core/logging';
import {
  accountGroupRow,
  accountRow,
  entryLineRows,
  entryRow,
  postgresBudgetsOn,
  postgresEntryTemplatesOn,
  type PostgresExecutor,
} from '@repo/core/server';
import { schema } from '@repo/db';
import { type LogicalBooks } from './books';
import { type MonthBudgets } from './budgets';
import { type Identifiers, type IssuedIds } from './identifiers';
import { type StoredId, type StoredIds } from './scenario';

export const ENTRIES_PER_CHUNK = 400;

export type Scope = <Outcome>(work: (executor: PostgresExecutor) => Promise<Outcome>) => Promise<Outcome>;

const chunksOf = <Item>(items: readonly Item[], size: number): Item[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const refused = (message: string): Result<never, DomainError> =>
  err(domainError('CONFLICT', message));

const byLogicalId = <Placed extends { readonly id: string }>(placed: readonly Placed[]): Placed[] =>
  placed.toSorted((first, second) => first.id.localeCompare(second.id));

export async function writeBooks(
  scope: Scope,
  userId: UserId,
  books: LogicalBooks,
  identifiers: Identifiers,
  issued: IssuedIds,
  logger: Logger,
): Promise<Result<StoredIds, DomainError>> {
  const starting = {
    groups: byLogicalId(books.starting.groups),
    accounts: byLogicalId(books.starting.accounts),
  };
  if (
    starting.groups.length !== issued.groups.length ||
    starting.accounts.length !== issued.accounts.length
  ) {
    return refused(
      'The Seed User was created with a starting Chart of accounts other than the one the books were made for, so they cannot be attached to it.',
    );
  }

  const groupIds = new Map<AccountGroupId, AccountGroupId>();
  for (const [index, group] of starting.groups.entries()) {
    const issuedId = issued.groups[index];
    if (issuedId === undefined) {
      return refused(`No id was issued for the Account group "${group.name}".`);
    }
    groupIds.set(group.id, issuedId);
  }
  const accountIds = new Map<AccountId, AccountId>();
  for (const [index, account] of starting.accounts.entries()) {
    const issuedId = issued.accounts[index];
    if (issuedId === undefined) {
      return refused(`No id was issued for the Account "${account.name}".`);
    }
    accountIds.set(account.id, issuedId);
  }
  const groups: AccountGroup[] = books.added.groups.map((group) => {
    const id = identifiers.newAccountGroupId();
    groupIds.set(group.id, id);
    return { ...group, id };
  });
  const accounts: Account[] = [];
  for (const account of books.added.accounts) {
    const groupId = account.groupId === null ? null : groupIds.get(account.groupId);
    if (groupId === undefined) {
      return refused(`The Account "${account.name}" sits in an Account group the books do not hold.`);
    }
    const id = identifiers.newAccountId();
    accountIds.set(account.id, id);
    accounts.push({ ...account, id, groupId });
  }

  const fixedStartingIds = starting.accounts
    .filter((account) => account.fixed)
    .flatMap((account) => accountIds.get(account.id) ?? []);

  const entryIds = new Map<EntryId, EntryId>();
  const entries: { readonly entry: Entry; readonly reverses: EntryId | null }[] = [];
  for (const logical of books.entries) {
    const lines = [];
    for (const line of logical.lines) {
      const account = accountIds.get(line.account);
      if (account === undefined) {
        return refused(`An Entry names Account ${line.account}, which the books do not hold.`);
      }
      lines.push({ ...line, account });
    }
    let reverses: EntryId | null = null;
    if (isReversal(logical)) {
      reverses = entryIds.get(logical.reverses) ?? null;
      if (reverses === null) {
        return refused(`A Reversal names Entry ${logical.reverses}, which does not come before it.`);
      }
    }
    const id = identifiers.newEntryId();
    entryIds.set(logical.id, id);
    entries.push({ entry: { ...logical, id, lines }, reverses });
  }

  const templates: EntryTemplate[] = [];
  for (const logical of books.templates) {
    const lines = [];
    for (const line of logical.lines) {
      const account = line.account === null ? null : accountIds.get(line.account);
      if (account === undefined) {
        return refused(`The template "${logical.title}" names an Account the books do not hold.`);
      }
      lines.push({ ...line, account });
    }
    templates.push({ ...logical, id: identifiers.newEntryTemplateId(), lines });
  }

  const budgets: MonthBudgets[] = [];
  for (const { month, amounts } of books.budgets) {
    const placed = [];
    for (const budget of amounts) {
      const account = accountIds.get(budget.account);
      if (account === undefined) {
        return refused(`A Budget of ${month} names an Account the books do not hold.`);
      }
      placed.push({ ...budget, account });
    }
    budgets.push({ month, amounts: placed });
  }

  const structure = await scope(async (transaction) => {
    if (fixedStartingIds.length > 0) {
      await transaction
        .update(schema.accounts)
        .set({ fixed: true })
        .where(and(eq(schema.accounts.userId, userId), inArray(schema.accounts.id, fixedStartingIds)));
    }
    if (groups.length > 0) {
      await transaction.insert(schema.accountGroups).values(groups.map((group) => accountGroupRow(userId, group)));
    }
    if (accounts.length > 0) {
      await transaction.insert(schema.accounts).values(accounts.map((account) => accountRow(userId, account)));
    }
    const repository = postgresEntryTemplatesOn(transaction, logger);
    for (const template of templates) {
      const added = await repository.add(userId, template, ENTRY_TEMPLATE_LIMIT);
      if (!added.ok) {
        return added;
      }
    }
    const budgetRepository = postgresBudgetsOn(transaction, logger);
    for (const { month, amounts } of budgets) {
      const saved = await budgetRepository.replaceMonth(userId, month, amounts);
      if (!saved.ok) {
        return saved;
      }
    }
    return ok(undefined);
  });
  if (!structure.ok) {
    return structure;
  }
  for (const chunk of chunksOf(entries, ENTRIES_PER_CHUNK)) {
    await scope(async (transaction) => {
      await transaction
        .insert(schema.entries)
        .values(chunk.map(({ entry, reverses }) => entryRow(userId, entry, reverses)));
      await transaction.insert(schema.entryLines).values(chunk.flatMap(({ entry }) => entryLineRows(userId, entry)));
    });
  }
  return ok(new Map<StoredId, StoredId>([...accountIds, ...groupIds, ...entryIds]));
}
