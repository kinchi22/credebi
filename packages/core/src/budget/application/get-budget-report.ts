import { type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { incomeStatement } from '../../entries/domain/income-statement';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { compareBudgets, type BudgetReport } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';
import { monthRange } from './month-range';

export type GetBudgetReportDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type GetBudgetReport = (auth: AuthContext, month: string) => Promise<Result<BudgetReport, DomainError>>;

export function createGetBudgetReport({ entries, accounts, budgets }: GetBudgetReportDependencies): GetBudgetReport {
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

    const sums = await entries.accountTotals(userId.value, range.value);
    if (!sums.ok) {
      return sums;
    }

    const planned = await budgets.readMonth(userId.value, month);
    if (!planned.ok) {
      return planned;
    }

    const statement = incomeStatement(chart.value, range.value, sums.value);
    return statement.ok ? compareBudgets(chart.value, range.value, statement.value, planned.value) : statement;
  };
}
