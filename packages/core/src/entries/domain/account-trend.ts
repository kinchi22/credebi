import { ok, type AccountType, type DomainError, type Money, type Result } from '@repo/contracts';
import { sumMoney } from '../../money/domain/money';
import { daysAfter, monthsAfter, type DayRange } from './search-range';
import { accountBalanceOf, asPastTheLimit, NO_SUMS, type SideSums } from './statement';

const MOST_TREND_MONTHS = 120;

export type TrendedAccountType = Extract<AccountType, 'revenue' | 'expense'>;

export type DaySums = SideSums & {
  readonly day: string;
};

export type TrendDay = {
  readonly day: string;
  readonly amount: Money;
};

export type AccountTrend = {
  readonly accountType: TrendedAccountType;
  readonly days: readonly TrendDay[];
  readonly change: Money;
};

export type DrawnTrend = {
  readonly accountType: TrendedAccountType;
  readonly range: DayRange;
};

export type SearchedEnds = {
  readonly [End in keyof DayRange]?: DayRange[End] | undefined;
};

function isTrended(accountType: AccountType): accountType is TrendedAccountType {
  return accountType === 'revenue' || accountType === 'expense';
}

export function drawnTrend(accountType: AccountType, { from, to }: SearchedEnds): DrawnTrend | undefined {
  if (!isTrended(accountType) || from === undefined || to === undefined || to >= monthsAfter(from, MOST_TREND_MONTHS)) {
    return undefined;
  }
  return { accountType, range: { from, to } };
}

function daysIn({ from, to }: DayRange): readonly string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = daysAfter(day, 1)) {
    days.push(day);
  }
  return days;
}

function summedTrend(
  accountType: TrendedAccountType,
  range: DayRange,
  sums: readonly DaySums[],
): Result<AccountTrend, DomainError> {
  const byDay = new Map(sums.map((named) => [named.day, named]));
  const days: TrendDay[] = [];
  for (const day of daysIn(range)) {
    const amount = accountBalanceOf(accountType, byDay.get(day) ?? NO_SUMS);
    if (!amount.ok) {
      return amount;
    }
    days.push({ day, amount: amount.value });
  }
  const change = sumMoney(days.map(({ amount }) => amount));
  return change.ok ? ok({ accountType, days, change: change.value }) : change;
}

export function accountTrend(
  accountType: TrendedAccountType,
  range: DayRange,
  sums: readonly DaySums[],
): Result<AccountTrend | undefined, DomainError> {
  return sums.length === 0 ? ok(undefined) : asPastTheLimit(summedTrend(accountType, range, sums));
}
