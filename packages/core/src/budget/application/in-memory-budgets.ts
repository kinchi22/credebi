import { ok, type UserId } from '@repo/contracts';
import { mergedBudgets, type Budget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export function inMemoryBudgets(): BudgetRepository {
  const stored = new Map<UserId, ReadonlyMap<string, readonly Budget[]>>();
  const monthsOf = (userId: UserId): ReadonlyMap<string, readonly Budget[]> => stored.get(userId) ?? new Map();

  return {
    readMonth: (userId, month) => Promise.resolve(ok(monthsOf(userId).get(month) ?? [])),
    readRange: (userId, { from, to }) =>
      Promise.resolve(
        ok(
          [...monthsOf(userId)]
            .filter(([month]) => month >= from && month <= to)
            .flatMap(([month, held]) => held.map((budget) => ({ ...budget, month }))),
        ),
      ),
    replaceMonth: (userId, month, budgets) => {
      stored.set(userId, new Map([...monthsOf(userId), [month, budgets]]));
      return Promise.resolve(ok(undefined));
    },
    changeMonth: (userId, month, changes, admit) => {
      const merged = mergedBudgets(monthsOf(userId).get(month) ?? [], changes);
      const admitted = admit(merged);
      if (admitted.ok) {
        stored.set(userId, new Map([...monthsOf(userId), [month, merged]]));
      }
      return Promise.resolve(admitted);
    },
    clearAccount: (userId, account) => {
      stored.set(
        userId,
        new Map([...monthsOf(userId)].map(([month, held]) => [month, held.filter((budget) => budget.account !== account)])),
      );
      return Promise.resolve(ok(undefined));
    },
  };
}
