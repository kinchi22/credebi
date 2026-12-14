import { ok, type AccountId, type AccountType, type DomainError, type Money, type Result } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { MONEY_ZERO } from '../../money/domain/money';
import { accountBalanceOf, sumsByAccount, type AccountSums } from './statement';

export type AccountBalance = {
  readonly account: AccountId;
  readonly name: string;
  readonly accountType: AccountType;
  readonly balance: Money;
};

export type BalancedAccounts = {
  readonly accounts: readonly Pick<Account, 'id' | 'name' | 'accountType'>[];
};

export function accountBalances(
  chart: BalancedAccounts,
  sums: readonly AccountSums[],
): Result<readonly AccountBalance[], DomainError> {
  const named = sumsByAccount(sums);
  const balances: AccountBalance[] = [];
  for (const { id, name, accountType } of chart.accounts) {
    const held = named.get(id);
    const balance = accountBalanceOf(accountType, held ?? { debit: MONEY_ZERO, credit: MONEY_ZERO });
    if (!balance.ok) {
      return balance;
    }
    balances.push({ account: id, name, accountType, balance: balance.value });
  }
  return ok(balances);
}
