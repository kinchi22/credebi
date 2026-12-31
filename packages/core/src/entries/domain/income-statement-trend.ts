import { andThen, ok, type DomainError, type Money, type Result } from '@repo/contracts';
import { type Chart } from '../../accounts/domain/account';
import { addMoney, negateMoney, sumMoney } from '../../money/domain/money';
import { byMonth, monthsOf, type MonthRange, type MonthSums } from './assets-and-liabilities-trend';
import { incomeStatement } from './income-statement';
import { calendarMonth } from './search-range';

export type IncomeStatementAmounts = {
  readonly revenue: Money;
  readonly expense: Money;
  readonly netIncome: Money;
};

export type IncomeStatementTrendMonth = IncomeStatementAmounts & {
  readonly month: string;
};

export type IncomeStatementTrend = {
  readonly total: IncomeStatementAmounts;
  readonly months: readonly IncomeStatementTrendMonth[];
  readonly recorded: boolean;
};

function totalOf(months: readonly IncomeStatementAmounts[]): Result<IncomeStatementAmounts, DomainError> {
  return andThen(sumMoney(months.map((month) => month.revenue)), (revenue) =>
    andThen(sumMoney(months.map((month) => month.expense)), (expense) =>
      andThen(addMoney(revenue, negateMoney(expense)), (netIncome) => ok({ revenue, expense, netIncome })),
    ),
  );
}

export function incomeStatementTrend(
  chart: Chart,
  range: MonthRange,
  sums: readonly MonthSums[],
): Result<IncomeStatementTrend, DomainError> {
  const movements = byMonth(sums);
  const months: IncomeStatementTrendMonth[] = [];
  for (const month of monthsOf(range)) {
    const statement = incomeStatement(chart, calendarMonth(month), movements.get(month) ?? []);
    if (!statement.ok) {
      return statement;
    }
    const { revenue, expense, netIncome } = statement.value;
    months.push({ month, revenue: revenue.total, expense: expense.total, netIncome });
  }
  const reported = new Set(
    chart.accounts
      .filter(({ accountType }) => accountType === 'revenue' || accountType === 'expense')
      .map(({ id }) => id),
  );
  return andThen(totalOf(months), (total) =>
    ok({ total, months, recorded: sums.some(({ account }) => reported.has(account)) }),
  );
}
