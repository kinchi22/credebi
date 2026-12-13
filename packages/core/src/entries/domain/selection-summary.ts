import {
  domainError,
  err,
  ok,
  type AccountId,
  type DomainError,
  type Money,
  type Result,
  type Side,
} from '@repo/contracts';
import { accountBalances, type AccountBalance, type BalancedAccounts } from './account-balances';
import { type AccountSums } from './statement';
import { MONEY_ZERO, addMoney, sumMoney } from '../../money/domain/money';

export type SelectedEntry = {
  readonly total: Money;
  readonly lines: readonly {
    readonly account: AccountId;
    readonly side: Side;
    readonly amount: Money;
  }[];
};

export type SelectionSummary = {
  readonly total: Money;
  readonly balances: readonly AccountBalance[];
};

export function selectionSummary(
  selected: readonly SelectedEntry[],
  chartInOrder: BalancedAccounts,
): Result<SelectionSummary, DomainError> {
  const total = sumMoney(selected.map((entry) => entry.total));
  if (!total.ok) {
    return total;
  }
  const sums = new Map<AccountId, AccountSums>();
  for (const { lines } of selected) {
    for (const line of lines) {
      const held = sums.get(line.account) ?? { account: line.account, debit: MONEY_ZERO, credit: MONEY_ZERO };
      const side = addMoney(held[line.side], line.amount);
      if (!side.ok) {
        return side;
      }
      sums.set(line.account, { ...held, [line.side]: side.value });
    }
  }
  const named = new Set(chartInOrder.accounts.map((account) => account.id));
  for (const account of sums.keys()) {
    if (!named.has(account)) {
      return err(domainError('NOT_FOUND', `Account ${account} is not in the User's chart of accounts.`));
    }
  }
  const balances = accountBalances(
    { accounts: chartInOrder.accounts.filter((account) => sums.has(account.id)) },
    [...sums.values()],
  );
  return balances.ok ? ok({ total: total.value, balances: balances.value }) : balances;
}
