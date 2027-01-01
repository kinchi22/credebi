import { ok, type AccountType, type DomainError, type Money, type Result } from '@repo/contracts';
import { addMoney, sumMoney } from '../../money/domain/money';
import { daysAfter, monthsAfter, type DayRange } from './search-range';
import { accountBalanceOf, NO_SUMS, type SideSums } from './statement';

const MOST_TREND_MONTHS = 120;

type AmountAccountType = Extract<AccountType, 'revenue' | 'expense'>;

type BalanceAccountType = Exclude<AccountType, AmountAccountType>;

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

export type UndrawnAccountTrend = TrendKind & { readonly undrawn: 'sumTooLarge' | 'rangeTooLong' };

export type SearchedEnds = {
  readonly [End in keyof DayRange]?: DayRange[End] | undefined;
};

export type SearchedTerms = {
  readonly title?: string | undefined;
  readonly memo?: string | undefined;
};

export type DrawnTrend = {
  readonly kind: TrendKind;
  readonly range: DayRange | undefined;
};

const isBlank = (term: string | undefined): boolean => (term ?? '').trim() === '';

export function trendKind(accountType: AccountType, { title, memo }: SearchedTerms): TrendKind {
  if (accountType === 'revenue' || accountType === 'expense') {
    return { figure: 'amount', accountType };
  }
  return { figure: isBlank(title) && isBlank(memo) ? 'balance' : 'change', accountType };
}

export function drawnTrend(
  accountType: AccountType,
  criteria: SearchedEnds & SearchedTerms,
  matched: readonly string[],
): DrawnTrend | undefined {
  const [first, ...later] = matched.toSorted();
  if (first === undefined) {
    return undefined;
  }
  const from = criteria.from ?? first;
  const to = criteria.to ?? later.at(-1) ?? first;
  const range = to < monthsAfter(from, MOST_TREND_MONTHS) ? { from, to } : undefined;
  return { kind: trendKind(accountType, criteria), range };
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

type Carried = {
  readonly days: readonly TrendDay[];
  readonly balance: Money;
};

function carriedDays(opening: Money, nets: readonly TrendDay[]): Result<Carried, DomainError> {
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
  return ok({ days, balance });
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
  const carried = carriedDays(opening.value, nets.value);
  return carried.ok ? ok({ ...kind, ...carried.value, change: change.value }) : carried;
}

export function accountTrend(
  accountType: AccountType,
  criteria: SearchedEnds & SearchedTerms,
  read: Result<DailySums, DomainError>,
): Result<AccountTrend | UndrawnAccountTrend | undefined, DomainError> {
  const tooLarge = ok({ ...trendKind(accountType, criteria), undrawn: 'sumTooLarge' } as const);
  if (!read.ok) {
    return read.error.code === 'INVALID_AMOUNT' ? tooLarge : read;
  }
  const drawn = drawnTrend(
    accountType,
    criteria,
    read.value.days.map(({ day }) => day),
  );
  if (drawn === undefined) {
    return ok(undefined);
  }
  if (drawn.range === undefined) {
    return ok({ ...drawn.kind, undrawn: 'rangeTooLong' });
  }
  const summed = summedTrend(drawn.kind, drawn.range, read.value);
  return summed.ok ? summed : tooLarge;
}
