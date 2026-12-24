import { type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { checkedBudgets, type Budget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';
import { monthRange } from './month-range';

export type SaveBudgetDependencies = {
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type SaveBudgetInput = {
  readonly month: string;
  readonly amounts: readonly Budget[];
};

export type SaveBudget = (auth: AuthContext, input: SaveBudgetInput) => Promise<Result<void, DomainError>>;

export function createSaveBudget({ accounts, budgets }: SaveBudgetDependencies): SaveBudget {
  return async (auth, { month, amounts }) => {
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

    const checked = checkedBudgets(chart.value, range.value, amounts);
    return checked.ok ? budgets.replaceMonth(userId.value, month, checked.value) : checked;
  };
}
