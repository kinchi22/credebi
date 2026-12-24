import { ok, type AccountId, type DomainError, type Money, type Result } from '@repo/contracts';
import { hasEndedBy, isActiveWithin, type Account, type Chart } from '@repo/core/accounts';
import { checkedBudgets, hasBudgets, type Budget } from '@repo/core/budget';
import { calendarMonth, monthsAfter, type Entry } from '@repo/core/entries';
import { moneyToMinorUnits, negateMoney, scaleMoney, sumMoney } from '@repo/core/money';

export type MonthBudgets = {
  readonly month: string;
  readonly amounts: readonly Budget[];
};

export const BUDGETED_MONTHS = 6;

export function monthBudgets(
  chart: Chart,
  month: string,
  amounts: readonly Budget[],
): Result<MonthBudgets, DomainError> {
  const checked = checkedBudgets(chart, calendarMonth(`${month}-01`), amounts);
  return checked.ok ? ok({ month, amounts: checked.value }) : checked;
}

export type RecentBudgets = {
  readonly chart: Chart;
  readonly entries: readonly Entry[];
  readonly referenceDate: string;
  readonly unbudgeted: readonly AccountId[];
  readonly step: number;
};

function actualOf(account: Account, month: string, entries: readonly Entry[]): Result<Money, DomainError> {
  const normal = account.accountType === 'expense' ? 'debit' : 'credit';
  return sumMoney(
    entries
      .filter((entry) => entry.entryDate.startsWith(month))
      .flatMap((entry) => entry.lines)
      .filter((line) => line.account === account.id)
      .map((line) => (line.side === normal ? line.amount : negateMoney(line.amount))),
  );
}

function usualAmount(
  account: Account,
  months: readonly string[],
  { entries, step }: Pick<RecentBudgets, 'entries' | 'step'>,
): Result<Money | undefined, DomainError> {
  const actuals: Money[] = [];
  for (const month of months) {
    if (isActiveWithin(account, calendarMonth(`${month}-01`))) {
      const actual = actualOf(account, month, entries);
      if (!actual.ok) {
        return actual;
      }
      actuals.push(actual.value);
    }
  }
  if (actuals.length === 0) {
    return ok(undefined);
  }
  const total = sumMoney(actuals);
  if (!total.ok) {
    return total;
  }
  const steps = scaleMoney(total.value, 1, actuals.length * step);
  if (!steps.ok) {
    return steps;
  }
  const usual = scaleMoney(steps.value, step, 1);
  if (!usual.ok) {
    return usual;
  }
  return ok(moneyToMinorUnits(usual.value) > 0 ? usual.value : undefined);
}

export function recentBudgets(recent: RecentBudgets): Result<readonly MonthBudgets[], DomainError> {
  const { chart, referenceDate, unbudgeted } = recent;
  const current = calendarMonth(referenceDate).from;
  const months = Array.from({ length: BUDGETED_MONTHS }, (_, index) =>
    monthsAfter(current, index + 1 - BUDGETED_MONTHS).slice(0, 7),
  );
  const whole = months.slice(0, -1);
  const usual: (Budget & { readonly of: Account })[] = [];
  for (const account of chart.accounts) {
    if (hasBudgets(account.accountType) && !unbudgeted.includes(account.id) && !hasEndedBy(account, current)) {
      const amount = usualAmount(account, whole, recent);
      if (!amount.ok) {
        return amount;
      }
      if (amount.value !== undefined) {
        usual.push({ account: account.id, amount: amount.value, of: account });
      }
    }
  }
  const budgets: MonthBudgets[] = [];
  for (const month of months) {
    const range = calendarMonth(`${month}-01`);
    const made = monthBudgets(
      chart,
      month,
      usual.filter(({ of }) => isActiveWithin(of, range)).map(({ account, amount }) => ({ account, amount })),
    );
    if (!made.ok) {
      return made;
    }
    budgets.push(made.value);
  }
  return ok(budgets);
}
