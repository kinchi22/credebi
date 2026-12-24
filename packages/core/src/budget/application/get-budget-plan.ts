import { ok, type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { budgetPlan, type BudgetPlan } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';
import { monthRange } from './month-range';

export type GetBudgetPlanDependencies = {
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type GetBudgetPlan = (auth: AuthContext, month: string) => Promise<Result<BudgetPlan, DomainError>>;

export function createGetBudgetPlan({ accounts, budgets }: GetBudgetPlanDependencies): GetBudgetPlan {
  return async (auth, month) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const range = monthRange(month);
    if (!range.ok) {
      return range;
    }

    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }

    const planned = await budgets.readMonth(userId.value, month);
    return planned.ok ? ok(budgetPlan(chart.value, range.value, planned.value)) : planned;
  };
}
