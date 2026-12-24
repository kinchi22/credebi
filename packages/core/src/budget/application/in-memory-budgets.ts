import { ok, type UserId } from '@repo/contracts';
import { type Budget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export function inMemoryBudgets(): BudgetRepository {
  const stored = new Map<string, readonly Budget[]>();
  const keyOf = (userId: UserId, month: string): string => JSON.stringify([userId, month]);

  return {
    readMonth: (userId, month) => Promise.resolve(ok(stored.get(keyOf(userId, month)) ?? [])),
    replaceMonth: (userId, month, budgets) => {
      stored.set(keyOf(userId, month), budgets);
      return Promise.resolve(ok(undefined));
    },
  };
}
