import { type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import {
  daysOfRange,
  makeMonthRange,
  type MonthRange,
} from '../../entries/domain/assets-and-liabilities-trend';
import { incomeStatement } from '../../entries/domain/income-statement';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { compareBudgets, type BudgetReport } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export type GetBudgetReportDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type GetBudgetReport = (auth: AuthContext, range: MonthRange) => Promise<Result<BudgetReport, DomainError>>;

export function createGetBudgetReport({ entries, accounts, budgets }: GetBudgetReportDependencies): GetBudgetReport {
  return async (auth, draft) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const range = makeMonthRange(draft);
    if (!range.ok) {
      return range;
    }
    const days = daysOfRange(range.value);

    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }

    const sums = await entries.accountTotals(userId.value, days);
    if (!sums.ok) {
      return sums;
    }

    const planned = await budgets.readRange(userId.value, range.value);
    if (!planned.ok) {
      return planned;
    }

    const statement = incomeStatement(chart.value, days, sums.value);
    return statement.ok ? compareBudgets(chart.value, statement.value, planned.value) : statement;
  };
}
