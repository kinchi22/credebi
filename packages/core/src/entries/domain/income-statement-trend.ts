import { andThen, ok, type DomainError, type Money, type Result, type TrendUnit } from '@repo/contracts';
import { type Chart } from '../../accounts/domain/account';
import { addMoney, negateMoney, sumMoney } from '../../money/domain/money';
import { byMonth, monthsOf, type MonthRange, type MonthSums } from './assets-and-liabilities-trend';
import { incomeStatement } from './income-statement';
import { asPastTheLimit } from './statement';
import { calendarMonth, monthIndexOf } from './search-range';

export type IncomeStatementAmounts = {
  readonly revenue: Money;
  readonly expense: Money;
  readonly netIncome: Money;
};

type MonthAmounts = IncomeStatementAmounts & {
  readonly month: string;
};

export type IncomeStatementTrendPeriod = IncomeStatementAmounts & {
  readonly from: string;
  readonly to: string;
  readonly partial: boolean;
};

export type IncomeStatementTrend = {
  readonly unit: TrendUnit;
  readonly total: IncomeStatementAmounts;
  readonly periods: readonly IncomeStatementTrendPeriod[];
  readonly recorded: boolean;
};

function totalOf(months: readonly IncomeStatementAmounts[]): Result<IncomeStatementAmounts, DomainError> {
  return andThen(sumMoney(months.map((month) => month.revenue)), (revenue) =>
    andThen(sumMoney(months.map((month) => month.expense)), (expense) =>
      andThen(addMoney(revenue, negateMoney(expense)), (netIncome) => ok({ revenue, expense, netIncome })),
    ),
  );
}

const MONTHS_IN: Readonly<Record<TrendUnit, number>> = { month: 1, quarter: 3, year: 12 };

function periodsOf(
  months: readonly MonthAmounts[],
  unit: TrendUnit,
): Result<readonly IncomeStatementTrendPeriod[], DomainError> {
  const size = MONTHS_IN[unit];
  const grouped = new Map<number, { from: string; to: string; months: MonthAmounts[] }>();
  for (const amounts of months) {
    const key = Math.floor(monthIndexOf(amounts.month) / size);
    const held = grouped.get(key) ?? { from: amounts.month, to: amounts.month, months: [] };
    grouped.set(key, { from: held.from, to: amounts.month, months: [...held.months, amounts] });
  }
  const periods: IncomeStatementTrendPeriod[] = [];
  for (const { from, to, months: counted } of grouped.values()) {
    const summed = totalOf(counted);
    if (!summed.ok) {
      return summed;
    }
    periods.push({ from, to, partial: counted.length < size, ...summed.value });
  }
  return ok(periods);
}

function summedTrend(
  chart: Chart,
  range: MonthRange,
  unit: TrendUnit,
  sums: readonly MonthSums[],
): Result<IncomeStatementTrend, DomainError> {
  const movements = byMonth(sums);
  const months: MonthAmounts[] = [];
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
  const recorded = sums.some(({ account }) => reported.has(account));
  return andThen(totalOf(months), (total) =>
    andThen(periodsOf(months, unit), (periods) => ok({ unit, total, periods, recorded })),
  );
}

export function incomeStatementTrend(
  chart: Chart,
  range: MonthRange,
  unit: TrendUnit,
  sums: readonly MonthSums[],
): Result<IncomeStatementTrend, DomainError> {
  return asPastTheLimit(summedTrend(chart, range, unit, sums));
}
