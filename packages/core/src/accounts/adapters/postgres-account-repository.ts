import { and, asc, eq, isNull, max, min, TransactionRollbackError, type SQL } from 'drizzle-orm';
import {
  accountTypeSchema,
  domainError,
  err,
  ok,
  type AccountGroupId,
  type AccountId,
  type AccountType,
  type DomainError,
  type Err,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { databaseFailure, FOREIGN_KEY_VIOLATION, UNIQUE_VIOLATION } from '../../auth/adapters/database-failure';
import { type PostgresExecutor } from '../../entries/adapters/postgres-entry-repository';
import { shownEntry } from '../../entries/adapters/shown-entry';
import { describeError } from '../../logging/domain/describe-error';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { type Account, type AccountGroup, type Chart } from '../domain/account';
import { type ShownSpan } from '../domain/active-period';
import { type AccountRemoval } from '../domain/removal';
import { type AccountRepository } from '../ports/account-repository';

export type PostgresAccountRepository = AccountRepository & {
  readonly close: () => Promise<void>;
};

type AccountRow = Omit<typeof schema.accounts.$inferSelect, 'userId' | 'removedAt'>;

type GroupRow = Omit<typeof schema.accountGroups.$inferSelect, 'userId'>;

export const accountRow = (userId: UserId, account: Account): typeof schema.accounts.$inferInsert => ({ ...account, userId });

export const accountGroupRow = (
  userId: UserId,
  group: AccountGroup,
): typeof schema.accountGroups.$inferInsert => ({ ...group, userId });

export function createPostgresAccountRepository(
  connectionString: string,
  logger: Logger,
): PostgresAccountRepository {
  const { database, close } = createDatabase(connectionString);
  return { ...postgresAccountsOn(database, logger), close };
}

export function postgresAccountsOn(database: PostgresExecutor, logger: Logger): AccountRepository {
  return {
    readChart: async (userId: UserId): Promise<Result<Chart, DomainError>> => {
      let rows: { readonly accounts: AccountRow[]; readonly groups: GroupRow[] };
      try {
        const [accounts, groups] = await Promise.all([
          database
            .select({
              id: schema.accounts.id,
              accountType: schema.accounts.accountType,
              groupId: schema.accounts.groupId,
              name: schema.accounts.name,
              description: schema.accounts.description,
              position: schema.accounts.position,
              activeFrom: schema.accounts.activeFrom,
              activeUntil: schema.accounts.activeUntil,
              fixed: schema.accounts.fixed,
            })
            .from(schema.accounts)
            .where(and(eq(schema.accounts.userId, userId), isNull(schema.accounts.removedAt)))
            .orderBy(asc(schema.accounts.position), asc(schema.accounts.id)),
          database
            .select({
              id: schema.accountGroups.id,
              accountType: schema.accountGroups.accountType,
              name: schema.accountGroups.name,
              description: schema.accountGroups.description,
              position: schema.accountGroups.position,
              collapsed: schema.accountGroups.collapsed,
            })
            .from(schema.accountGroups)
            .where(eq(schema.accountGroups.userId, userId))
            .orderBy(asc(schema.accountGroups.position), asc(schema.accountGroups.id)),
        ]);
        rows = { accounts, groups };
      } catch (error) {
        return databaseFailure(
          logger,
          'accounts.read_failed',
          error,
          'The chart of accounts could not be read.',
        );
      }

      const accounts: Account[] = [];
      for (const row of rows.accounts) {
        const accountType = storedAccountType(logger, row.accountType, {
          event: 'accounts.stored_account_invalid',
          accountId: row.id,
        });
        if (!accountType.ok) {
          return accountType;
        }
        const { position } = row;
        if (position === null) {
          logger.error(
            { event: 'accounts.stored_account_unplaced', accountId: row.id },
            'A stored Account has no position, so the chart was not read.',
          );
          return err(domainError('DEPENDENCY_UNAVAILABLE', 'A stored Account has no position.'));
        }
        accounts.push({
          ...row,
          position,
          id: row.id as AccountId,
          accountType: accountType.value,
          groupId: row.groupId as AccountGroupId | null,
        });
      }

      const groups: AccountGroup[] = [];
      for (const row of rows.groups) {
        const accountType = storedAccountType(logger, row.accountType, {
          event: 'accounts.stored_group_invalid',
          accountGroupId: row.id,
        });
        if (!accountType.ok) {
          return accountType;
        }
        groups.push({ ...row, id: row.id as AccountGroupId, accountType: accountType.value });
      }

      return ok({ accounts, groups });
    },

    addAccount: async (userId: UserId, account: Account): Promise<Result<void, DomainError>> => {
      try {
        await database.insert(schema.accounts).values(accountRow(userId, account));
        return ok(undefined);
      } catch (error) {
        return saveFailure(logger, 'accounts.add_failed', error, account);
      }
    },

    updateAccount: async (userId: UserId, account: Account): Promise<Result<void, DomainError>> => {
      let updated: { readonly id: string }[];
      try {
        updated = await database
          .update(schema.accounts)
          .set({
            groupId: account.groupId,
            name: account.name,
            description: account.description,
            position: account.position,
            activeFrom: account.activeFrom,
            activeUntil: account.activeUntil,
            fixed: account.fixed,
          })
          .where(heldAccount(userId, account.id))
          .returning({ id: schema.accounts.id });
      } catch (error) {
        return saveFailure(logger, 'accounts.update_failed', error, account);
      }
      return updated.length === 0
        ? err(domainError('NOT_FOUND', `Account ${account.id} is not in the User's chart of accounts.`))
        : ok(undefined);
    },

    addGroup: async (userId: UserId, group: AccountGroup): Promise<Result<void, DomainError>> => {
      try {
        await database.insert(schema.accountGroups).values(accountGroupRow(userId, group));
        return ok(undefined);
      } catch (error) {
        return groupSaveFailure(logger, 'accounts.add_group_failed', error, group);
      }
    },

    updateGroup: async (userId: UserId, group: AccountGroup): Promise<Result<void, DomainError>> => {
      let updated: { readonly id: string }[];
      try {
        updated = await database
          .update(schema.accountGroups)
          .set({ name: group.name, description: group.description })
          .where(and(eq(schema.accountGroups.id, group.id), eq(schema.accountGroups.userId, userId)))
          .returning({ id: schema.accountGroups.id });
      } catch (error) {
        return groupSaveFailure(logger, 'accounts.update_group_failed', error, group);
      }
      return updated.length === 0
        ? err(
            domainError('NOT_FOUND', `Account group ${group.id} is not in the User's chart of accounts.`),
          )
        : ok(undefined);
    },

    collapseGroup: async (
      userId: UserId,
      id: AccountGroupId,
      collapsed: boolean,
    ): Promise<Result<void, DomainError>> => {
      let updated: { readonly id: string }[];
      try {
        updated = await database
          .update(schema.accountGroups)
          .set({ collapsed })
          .where(and(eq(schema.accountGroups.id, id), eq(schema.accountGroups.userId, userId)))
          .returning({ id: schema.accountGroups.id });
      } catch (error) {
        return databaseFailure(
          logger,
          'accounts.collapse_group_failed',
          error,
          'Whether the Account group is collapsed could not be kept.',
        );
      }
      return updated.length === 0
        ? err(domainError('NOT_FOUND', `Account group ${id} is not in the User's chart of accounts.`))
        : ok(undefined);
    },

    placeNodes: async (userId: UserId, placed: Chart): Promise<Result<void, DomainError>> => {
      try {
        await database.transaction(async (transaction) => {
          const counts: number[] = [];
          for (const account of placed.accounts) {
            const updated = await transaction
              .update(schema.accounts)
              .set({ groupId: account.groupId, position: account.position })
              .where(heldAccount(userId, account.id))
              .returning({ id: schema.accounts.id });
            counts.push(updated.length);
          }
          for (const group of placed.groups) {
            const updated = await transaction
              .update(schema.accountGroups)
              .set({ position: group.position })
              .where(
                and(eq(schema.accountGroups.id, group.id), eq(schema.accountGroups.userId, userId)),
              )
              .returning({ id: schema.accountGroups.id });
            counts.push(updated.length);
          }
          if (counts.includes(0)) {
            transaction.rollback();
          }
        });
        return ok(undefined);
      } catch (error) {
        if (
          error instanceof TransactionRollbackError ||
          describeError(error).code === FOREIGN_KEY_VIOLATION
        ) {
          return err(
            domainError('NOT_FOUND', "A node to place is not in the User's chart of accounts."),
          );
        }
        return databaseFailure(logger, 'accounts.place_failed', error, 'The chart could not be reordered.');
      }
    },

    readShownSpan: async (
      userId: UserId,
      id: AccountId,
    ): Promise<Result<ShownSpan | null, DomainError>> => {
      try {
        const [span] = await database
          .select({ first: min(schema.entries.entryDate), last: max(schema.entries.entryDate) })
          .from(schema.entryLines)
          .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
          .where(
            and(
              eq(schema.entryLines.accountId, id),
              eq(schema.entries.userId, userId),
              shownEntry(),
            ),
          );
        return ok(
          span?.first == null || span.last == null ? null : { first: span.first, last: span.last },
        );
      } catch (error) {
        return databaseFailure(
          logger,
          'accounts.shown_span_read_failed',
          error,
          'The days Entries name the Account on could not be read.',
        );
      }
    },

    removeAccount: async (
      userId: UserId,
      id: AccountId,
      removedAt: Date,
    ): Promise<Result<AccountRemoval, DomainError>> => {
      let removal: AccountRemoval | null;
      try {
        removal = await database.transaction(async (transaction) => {
          const [held] = await transaction
            .select({ id: schema.accounts.id })
            .from(schema.accounts)
            .where(heldAccount(userId, id))
            .for('update');
          if (held === undefined) {
            return null;
          }
          const naming = (shown: boolean) =>
            transaction
              .select({ entryId: schema.entryLines.entryId })
              .from(schema.entryLines)
              .innerJoin(schema.entries, eq(schema.entries.id, schema.entryLines.entryId))
              .where(and(eq(schema.entryLines.accountId, id), shown ? shownEntry() : undefined))
              .limit(1);
          if ((await naming(true)).length > 0) {
            return 'refused';
          }
          if ((await naming(false)).length > 0) {
            await transaction
              .update(schema.accounts)
              .set({ removedAt, groupId: null, position: null })
              .where(eq(schema.accounts.id, id));
            return 'marked';
          }
          await transaction.delete(schema.accounts).where(eq(schema.accounts.id, id));
          return 'deleted';
        });
      } catch (error) {
        return databaseFailure(logger, 'accounts.remove_failed', error, 'The Account could not be removed.');
      }
      return removal === null
        ? err(domainError('NOT_FOUND', `Account ${id} is not in the User's chart of accounts.`))
        : ok(removal);
    },

    deleteGroup: async (userId: UserId, id: AccountGroupId): Promise<Result<void, DomainError>> => {
      let deleted: { readonly id: string }[];
      try {
        deleted = await database
          .delete(schema.accountGroups)
          .where(and(eq(schema.accountGroups.id, id), eq(schema.accountGroups.userId, userId)))
          .returning({ id: schema.accountGroups.id });
      } catch (error) {
        return deleteFailure(
          logger,
          'accounts.delete_group_failed',
          error,
          `Account group ${id} holds Accounts, so it cannot be deleted.`,
          'The Account group could not be deleted.',
        );
      }
      return deleted.length === 0
        ? err(domainError('NOT_FOUND', `Account group ${id} is not in the User's chart of accounts.`))
        : ok(undefined);
    },
  };
}

function heldAccount(userId: UserId, id: AccountId): SQL | undefined {
  return and(
    eq(schema.accounts.id, id),
    eq(schema.accounts.userId, userId),
    isNull(schema.accounts.removedAt),
  );
}

function storedAccountType(
  logger: Logger,
  stored: string,
  fields: LogFields,
): Result<AccountType, DomainError> {
  const accountType = accountTypeSchema.safeParse(stored);
  if (accountType.success) {
    return ok(accountType.data);
  }
  logger.error(
    fields,
    'A stored Account or Account group has no valid Account type, so the chart was not read.',
  );
  return err(
    domainError('DEPENDENCY_UNAVAILABLE', 'A stored Account or Account group has no valid Account type.'),
  );
}

function saveFailure(
  logger: Logger,
  event: string,
  error: unknown,
  account: Account,
): Err<DomainError> {
  const { code } = describeError(error);
  if (code === UNIQUE_VIOLATION) {
    return err(domainError('NAME_TAKEN', `Another Account is named "${account.name}".`));
  }
  if (code === FOREIGN_KEY_VIOLATION && account.groupId !== null) {
    return err(
      domainError(
        'NOT_FOUND',
        `Account group ${account.groupId} is not one of the User's Account groups of this Account type.`,
      ),
    );
  }
  return databaseFailure(logger, event, error, 'The Account could not be saved.');
}

function groupSaveFailure(
  logger: Logger,
  event: string,
  error: unknown,
  group: AccountGroup,
): Err<DomainError> {
  if (describeError(error).code === UNIQUE_VIOLATION) {
    return err(
      domainError('NAME_TAKEN', `Another Account group of this Account type is named "${group.name}".`),
    );
  }
  return databaseFailure(logger, event, error, 'The Account group could not be saved.');
}

function deleteFailure(
  logger: Logger,
  event: string,
  error: unknown,
  inUse: string,
  failed: string,
): Err<DomainError> {
  if (describeError(error).code === FOREIGN_KEY_VIOLATION) {
    return err(domainError('IN_USE', inUse));
  }
  return databaseFailure(logger, event, error, failed);
}
