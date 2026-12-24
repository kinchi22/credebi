import { and, eq, sql } from 'drizzle-orm';
import {
  accountIdSchema,
  moneySchema,
  ok,
  type DomainError,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { databaseFailure } from '../../auth/adapters/database-failure';
import { type Logger } from '../../logging/ports/logger';
import { type Budget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export type PostgresBudgetRepository = BudgetRepository & {
  close: () => Promise<void>;
};

const firstDay = (month: string): string => `${month}-01`;

export function createPostgresBudgetRepository(connectionString: string, logger: Logger): PostgresBudgetRepository {
  const { database, close } = createDatabase(connectionString);
  const table = schema.budgets;
  const inMonth = (userId: UserId, month: string) => and(eq(table.userId, userId), eq(table.month, firstDay(month)));

  return {
    readMonth: async (userId, month): Promise<Result<readonly Budget[], DomainError>> => {
      let rows: { readonly account: string; readonly amount: number }[];
      try {
        rows = await database
          .select({ account: table.accountId, amount: table.amount })
          .from(table)
          .where(inMonth(userId, month))
          .orderBy(table.accountId);
      } catch (error) {
        return databaseFailure(logger, 'budgets.read_failed', error, 'The budgets could not be read.');
      }
      return ok(
        rows.map(({ account, amount }) => ({
          account: accountIdSchema.parse(account),
          amount: moneySchema.parse(amount),
        })),
      );
    },

    replaceMonth: async (userId, month, budgets): Promise<Result<void, DomainError>> => {
      try {
        await database.transaction(async (transaction) => {
          await transaction.execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${`budgets/${userId}/${month}`}, 0))`,
          );
          await transaction.delete(table).where(inMonth(userId, month));
          if (budgets.length > 0) {
            await transaction.insert(table).values(
              budgets.map(({ account, amount }) => ({
                userId,
                accountId: account,
                month: firstDay(month),
                amount,
              })),
            );
          }
        });
        return ok(undefined);
      } catch (error) {
        return databaseFailure(logger, 'budgets.save_failed', error, 'The budgets could not be saved.');
      }
    },

    close,
  };
}
