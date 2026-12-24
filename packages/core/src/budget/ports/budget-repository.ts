import { type DomainError, type Result, type UserId } from '@repo/contracts';
import { type Budget } from '../domain/budget';

export type BudgetRepository = {
  readonly readMonth: (userId: UserId, month: string) => Promise<Result<readonly Budget[], DomainError>>;
  readonly replaceMonth: (
    userId: UserId,
    month: string,
    budgets: readonly Budget[],
  ) => Promise<Result<void, DomainError>>;
};
