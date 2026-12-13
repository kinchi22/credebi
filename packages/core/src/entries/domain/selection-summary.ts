import {
  domainError,
  err,
  ok,
  type AccountId,
  type AccountType,
  type DomainError,
  type Money,
  type Result,
  type Side,
} from '@repo/contracts';
import { accountBalanceOf, type AccountSums } from './statement';
import { MONEY_ZERO, addMoney, sumMoney } from '../../money/domain/money';

export type SelectedEntry = {
  readonly total: Money;
  readonly lines: readonly {
    readonly account: AccountId;
    readonly side: Side;
    readonly amount: Money;
  }[];
};

export type ChartedAccount = {
  readonly id: AccountId;
  readonly name: string;
  readonly accountType: AccountType;
};

export type AccountNet = {
  readonly account: AccountId;
  readonly name: string;
  readonly accountType: AccountType;
  readonly net: Money;
};

export type SelectionSummary = {
  readonly total: Money;
  readonly nets: readonly AccountNet[];
};

export function selectionSummary(
  selected: readonly SelectedEntry[],
  chartInOrder: readonly ChartedAccount[],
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
  const named = new Set(chartInOrder.map((account) => account.id));
  for (const account of sums.keys()) {
    if (!named.has(account)) {
      return err(domainError('NOT_FOUND', `Account ${account} is not in the User's chart of accounts.`));
    }
  }
  const nets: AccountNet[] = [];
  for (const { id, name, accountType } of chartInOrder) {
    const held = sums.get(id);
    if (held === undefined) {
      continue;
    }
    const net = accountBalanceOf(accountType, held);
    if (!net.ok) {
      return net;
    }
    nets.push({ account: id, name, accountType, net: net.value });
  }
  return ok({ total: total.value, nets });
}
