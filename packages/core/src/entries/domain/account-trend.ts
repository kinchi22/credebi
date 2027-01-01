import { ok, type AccountType, type DomainError, type Money, type Result } from '@repo/contracts';
import { addMoney, sumMoney } from '../../money/domain/money';
import { type SearchCriteria } from './search-criteria';
import { daysAfter, monthsAfter, type DayRange } from './search-range';
import { accountBalanceOf, asPastTheLimit, NO_SUMS, type SideSums } from './statement';

const MOST_TREND_MONTHS = 120;

export type AmountAccountType = Extract<AccountType, 'revenue' | 'expense'>;

export type BalanceAccountType = Exclude<AccountType, AmountAccountType>;

export type TrendKind =
  | { readonly figure: 'balance'; readonly accountType: BalanceAccountType }
  | { readonly figure: 'change'; readonly accountType: BalanceAccountType }
  | { readonly figure: 'amount'; readonly accountType: AmountAccountType };

export type DaySums = SideSums & {
  readonly day: string;
};

export type DailySums = {
  readonly opening: SideSums;
  readonly days: readonly DaySums[];
};

export type TrendDay = {
  readonly day: string;
  readonly amount: Money;
};

type TrendFigures = {
  readonly days: readonly TrendDay[];
  readonly change: Money;
};

export type AccountTrend = TrendFigures &
  (
    | (Extract<TrendKind, { figure: 'balance' }> & { readonly balance: Money })
    | Exclude<TrendKind, { figure: 'balance' }>
  );

export function trendKind(accountType: AccountType, { title, memo }: SearchCriteria): TrendKind {
  if (accountType === 'revenue' || accountType === 'expense') {
    return { figure: 'amount', accountType };
  }
  return { figure: title === undefined && memo === undefined ? 'balance' : 'change', accountType };
}

export function trendRange({ from, to }: Partial<DayRange>): DayRange | undefined {
  if (from === undefined || to === undefined || to >= monthsAfter(from, MOST_TREND_MONTHS)) {
    return undefined;
  }
  return { from, to };
}

function daysIn({ from, to }: DayRange): readonly string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = daysAfter(day, 1)) {
    days.push(day);
  }
  return days;
}

function netDays(
  accountType: AccountType,
  range: DayRange,
  sums: readonly DaySums[],
): Result<readonly TrendDay[], DomainError> {
  const byDay = new Map(sums.map((named) => [named.day, named]));
  const days: TrendDay[] = [];
  for (const day of daysIn(range)) {
    const amount = accountBalanceOf(accountType, byDay.get(day) ?? NO_SUMS);
    if (!amount.ok) {
      return amount;
    }
    days.push({ day, amount: amount.value });
  }
  return ok(days);
}

function carriedDays(opening: Money, nets: readonly TrendDay[]): Result<readonly TrendDay[], DomainError> {
  let balance = opening;
  const days: TrendDay[] = [];
  for (const { day, amount } of nets) {
    const carried = addMoney(balance, amount);
    if (!carried.ok) {
      return carried;
    }
    balance = carried.value;
    days.push({ day, amount: balance });
  }
  return ok(days);
}

function summedTrend(kind: TrendKind, range: DayRange, sums: DailySums): Result<AccountTrend, DomainError> {
  const nets = netDays(kind.accountType, range, sums.days);
  if (!nets.ok) {
    return nets;
  }
  const change = sumMoney(nets.value.map(({ amount }) => amount));
  if (!change.ok) {
    return change;
  }
  if (kind.figure !== 'balance') {
    return ok({ ...kind, days: nets.value, change: change.value });
  }
  const opening = accountBalanceOf(kind.accountType, sums.opening);
  if (!opening.ok) {
    return opening;
  }
  const balance = addMoney(opening.value, change.value);
  if (!balance.ok) {
    return balance;
  }
  const days = carriedDays(opening.value, nets.value);
  return days.ok ? ok({ ...kind, days: days.value, change: change.value, balance: balance.value }) : days;
}

export function accountTrend(
  kind: TrendKind,
  range: DayRange,
  sums: DailySums,
): Result<AccountTrend | undefined, DomainError> {
  return sums.days.length === 0 ? ok(undefined) : asPastTheLimit(summedTrend(kind, range, sums));
}
