import { ok, type DomainError, type Result, type UserId } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import {
  daysOfRange,
  makeMonthRange,
  type MonthRange,
  type MonthSums,
} from '../../entries/domain/assets-and-liabilities-trend';
import { incomeStatement } from '../../entries/domain/income-statement';
import { type AccountSums } from '../../entries/domain/statement';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { compareBudgets, monthsWithoutBudget, unbudgetedMonths, type BudgetReport } from '../domain/budget';
import { type BudgetRepository } from '../ports/budget-repository';

export type GetBudgetReportDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
  readonly budgets: BudgetRepository;
};

export type GetBudgetReport = (auth: AuthContext, range: MonthRange) => Promise<Result<BudgetReport, DomainError>>;

async function actualsByMonth(
  entries: EntryRepository,
  userId: UserId,
  range: MonthRange,
  wholeRange: readonly AccountSums[],
): Promise<Result<readonly MonthSums[], DomainError>> {
  return range.from === range.to
    ? ok(wholeRange.map((sums) => ({ ...sums, month: range.from })))
    : entries.monthlyAccountTotalsWithin(userId, range);
}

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
    if (!statement.ok) {
      return statement;
    }
    const compared = compareBudgets(chart.value, statement.value, planned.value);
    if (!compared.ok) {
      return compared;
    }

    const withoutBudget = monthsWithoutBudget(chart.value, range.value, planned.value);
    if (withoutBudget.length === 0) {
      return ok({ ...compared.value, unbudgetedMonths: [] });
    }
    const actuals = await actualsByMonth(entries, userId.value, range.value, sums.value);
    return actuals.ok
      ? ok({ ...compared.value, unbudgetedMonths: unbudgetedMonths(chart.value, withoutBudget, actuals.value) })
      : actuals;
  };
}
