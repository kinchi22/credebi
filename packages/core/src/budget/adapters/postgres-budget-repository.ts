import { and, between, eq, inArray, sql } from 'drizzle-orm';
import {
  accountIdSchema,
  domainError,
  err,
  moneySchema,
  ok,
  type AccountId,
  type DomainError,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { databaseFailure } from '../../auth/adapters/database-failure';
import { unheldAccount, type PostgresExecutor } from '../../entries/adapters/postgres-entry-repository';
import { type Logger } from '../../logging/ports/logger';
import { mergedBudgets, type Budget, type MonthBudget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export type PostgresBudgetRepository = BudgetRepository & {
  close: () => Promise<void>;
};

const firstDay = (month: string): string => `${month}-01`;

export function createPostgresBudgetRepository(connectionString: string, logger: Logger): PostgresBudgetRepository {
  const { database, close } = createDatabase(connectionString);
  return { ...postgresBudgetsOn(database, logger), close };
}

export function postgresBudgetsOn(database: PostgresExecutor, logger: Logger): BudgetRepository {
  const table = schema.budgets;
  const inMonth = (userId: UserId, month: string) => and(eq(table.userId, userId), eq(table.month, firstDay(month)));

  const rowsIn = (executor: PostgresExecutor, userId: UserId, month: string) =>
    executor
      .select({ account: table.accountId, amount: table.amount })
      .from(table)
      .where(inMonth(userId, month))
      .orderBy(table.accountId);

  const budgetOf = ({ account, amount }: Awaited<ReturnType<typeof rowsIn>>[number]): Budget => ({
    account: accountIdSchema.parse(account),
    amount: moneySchema.parse(amount),
  });

  const budgetsOf = (rows: Awaited<ReturnType<typeof rowsIn>>): readonly Budget[] => rows.map(budgetOf);

  const lockMonth = async (transaction: PostgresExecutor, userId: UserId, month: string): Promise<void> => {
    await transaction.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`budgets/${userId}/${month}`}, 0))`,
    );
  };

  const insert = async (
    transaction: PostgresExecutor,
    userId: UserId,
    month: string,
    budgets: readonly Budget[],
  ): Promise<void> => {
    if (budgets.length > 0) {
      await transaction.insert(table).values(
        budgets.map(({ account, amount }) => ({ userId, accountId: account, month: firstDay(month), amount })),
      );
    }
  };

  const unheld = (account: AccountId): Result<never, DomainError> =>
    err(
      domainError('INVALID_INPUT', `A budget names Account ${account}, which is not in the User's chart of accounts.`),
    );

  return {
    readMonth: async (userId, month): Promise<Result<readonly Budget[], DomainError>> => {
      let rows: Awaited<ReturnType<typeof rowsIn>>;
      try {
        rows = await rowsIn(database, userId, month);
      } catch (error) {
        return databaseFailure(logger, 'budgets.read_failed', error, 'The budgets could not be read.');
      }
      return ok(budgetsOf(rows));
    },

    readRange: async (userId, { from, to }): Promise<Result<readonly MonthBudget[], DomainError>> => {
      let rows: { month: string; account: string; amount: number }[];
      try {
        rows = await database
          .select({ month: table.month, account: table.accountId, amount: table.amount })
          .from(table)
          .where(and(eq(table.userId, userId), between(table.month, firstDay(from), firstDay(to))));
      } catch (error) {
        return databaseFailure(logger, 'budgets.read_failed', error, 'The budgets could not be read.');
      }
      return ok(rows.map(({ month, ...row }) => ({ ...budgetOf(row), month: month.slice(0, 7) })));
    },

    replaceMonth: async (userId, month, budgets): Promise<Result<void, DomainError>> => {
      try {
        return await database.transaction(async (transaction) => {
          await lockMonth(transaction, userId, month);
          const missing = await unheldAccount(transaction, userId, budgets.map(({ account }) => account));
          if (missing !== undefined) {
            return unheld(missing);
          }
          await transaction.delete(table).where(inMonth(userId, month));
          await insert(transaction, userId, month, budgets);
          return ok(undefined);
        });
      } catch (error) {
        return databaseFailure(logger, 'budgets.save_failed', error, 'The budgets could not be saved.');
      }
    },

    changeMonth: async (userId, month, changes, admit): Promise<Result<void, DomainError>> => {
      try {
        return await database.transaction(async (transaction) => {
          await lockMonth(transaction, userId, month);
          const named = changes.map(({ account }) => account);
          const missing = await unheldAccount(transaction, userId, named);
          if (missing !== undefined) {
            return unheld(missing);
          }
          const merged = mergedBudgets(budgetsOf(await rowsIn(transaction, userId, month)), changes);
          const admitted = admit(merged);
          if (!admitted.ok) {
            return admitted;
          }
          await transaction.delete(table).where(and(inMonth(userId, month), inArray(table.accountId, named)));
          await insert(transaction, userId, month, merged.filter(({ account }) => named.includes(account)));
          return ok(undefined);
        });
      } catch (error) {
        return databaseFailure(logger, 'budgets.change_failed', error, 'The budgets could not be changed.');
      }
    },

    clearAccount: async (userId: UserId, account: AccountId): Promise<Result<void, DomainError>> => {
      try {
        await database.delete(table).where(and(eq(table.accountId, account), eq(table.userId, userId)));
      } catch (error) {
        return databaseFailure(
          logger,
          'budgets.clear_account_failed',
          error,
          'The budgets of the Account could not be deleted.',
        );
      }
      return ok(undefined);
    },
  };
}
