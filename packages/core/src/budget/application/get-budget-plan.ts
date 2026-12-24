import { ok, type DomainError, type Result, type UserId } from '@repo/contracts';
import { type Chart } from '../../accounts/domain/account';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { monthAfter } from '../../entries/domain/assets-and-liabilities-trend';
import { incomeStatement } from '../../entries/domain/income-statement';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { budgetPlan, type BudgetPlan, type LastMonth } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';
import { monthRange } from './month-range';

export type GetBudgetPlanDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type GetBudgetPlan = (auth: AuthContext, month: string) => Promise<Result<BudgetPlan, DomainError>>;

export function createGetBudgetPlan({ entries, accounts, budgets }: GetBudgetPlanDependencies): GetBudgetPlan {
  const lastMonthOf = async (
    userId: UserId,
    chart: Chart,
    month: string,
  ): Promise<Result<LastMonth | null, DomainError>> => {
    const before = monthAfter(month, -1);
    const range = monthRange(before);
    if (!range.ok) {
      return ok(null);
    }

    const planned = await budgets.readMonth(userId, before);
    if (!planned.ok) {
      return planned;
    }

    const sums = await entries.accountTotals(userId, range.value);
    if (!sums.ok) {
      return sums;
    }

    const statement = incomeStatement(chart, range.value, sums.value);
    return statement.ok ? ok({ range: range.value, budgets: planned.value, statement: statement.value }) : statement;
  };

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
    if (!planned.ok) {
      return planned;
    }

    const last = await lastMonthOf(userId.value, chart.value, month);
    return last.ok ? ok(budgetPlan(chart.value, range.value, planned.value, last.value)) : last;
  };
}
