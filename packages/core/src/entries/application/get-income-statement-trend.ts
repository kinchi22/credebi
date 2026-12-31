import { type DomainError, type Result, type TrendUnit } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { makeMonthRange, type MonthRange } from '../domain/assets-and-liabilities-trend';
import { incomeStatementTrend, type IncomeStatementTrend } from '../domain/income-statement-trend';
import { type EntryRepository } from '../ports/entry-repository';

export type GetIncomeStatementTrendDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
};

export type GetIncomeStatementTrend = (
  auth: AuthContext,
  range: MonthRange,
  unit: TrendUnit,
) => Promise<Result<IncomeStatementTrend, DomainError>>;

export function createGetIncomeStatementTrend({
  entries,
  accounts,
}: GetIncomeStatementTrendDependencies): GetIncomeStatementTrend {
  return async (auth, draft, unit) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const range = makeMonthRange(draft);
    if (!range.ok) {
      return range;
    }

    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }

    const sums = await entries.monthlyAccountTotalsWithin(userId.value, range.value);
    if (!sums.ok) {
      return sums;
    }

    return incomeStatementTrend(chart.value, range.value, unit, sums.value);
  };
}
