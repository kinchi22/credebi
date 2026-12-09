import { type DomainError, type Result } from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { accountBalances, type AccountBalance } from '../domain/account-balances';
import { type EntryRepository } from '../ports/entry-repository';

export type GetAccountBalancesDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
};

export type GetAccountBalances = (
  auth: AuthContext,
) => Promise<Result<readonly AccountBalance[], DomainError>>;

const LAST_DAY = '9999-12-31';

export function createGetAccountBalances({
  entries,
  accounts,
}: GetAccountBalancesDependencies): GetAccountBalances {
  return async (auth) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }

    const sums = await entries.accountTotals(userId.value, { to: LAST_DAY });
    if (!sums.ok) {
      return sums;
    }

    return accountBalances(chart.value, sums.value);
  };
}
