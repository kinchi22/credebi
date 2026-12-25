import { type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { checkedAmounts, checkedTotals, type Budget } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';
import { monthRange } from './month-range';

export type SetBudgetsDependencies = {
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type SetBudgetsInput = {
  readonly month: string;
  readonly amounts: readonly Budget[];
};

export type SetBudgets = (auth: AuthContext, input: SetBudgetsInput) => Promise<Result<void, DomainError>>;

export function createSetBudgets({ accounts, budgets }: SetBudgetsDependencies): SetBudgets {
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

    const checked = checkedAmounts(chart.value, range.value, amounts);
    return checked.ok
      ? budgets.changeMonth(userId.value, month, checked.value, (merged) =>
          checkedTotals(chart.value, range.value, merged),
        )
      : checked;
  };
}
