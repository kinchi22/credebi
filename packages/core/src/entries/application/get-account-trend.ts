import { ok, type DomainError, type Result } from '@repo/contracts';
import { accountNames } from '../../accounts/domain/account';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { accountTrend, drawnTrend, type AccountTrend, type UndrawnAccountTrend } from '../domain/account-trend';
import { makeSearchCriteria, type SearchCriteriaDraft } from '../domain/search-criteria';
import { type EntryRepository } from '../ports/entry-repository';

export type GetAccountTrendDependencies = {
  readonly entries: EntryRepository;
  readonly accounts: AccountRepository;
};

export type GetAccountTrend = (
  auth: AuthContext,
  criteria: SearchCriteriaDraft,
) => Promise<Result<AccountTrend | UndrawnAccountTrend | undefined, DomainError>>;

export function createGetAccountTrend({ entries, accounts }: GetAccountTrendDependencies): GetAccountTrend {
  return async (auth, draft) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }

    const criteria = makeSearchCriteria(draft, accountNames(chart.value.accounts));
    if (!criteria.ok) {
      return criteria;
    }

    const account = chart.value.accounts.find(({ id }) => id === criteria.value.account);
    if (account === undefined) {
      return ok(undefined);
    }

    const drawn = drawnTrend(account.accountType, criteria.value);
    if (drawn === undefined) {
      return ok(undefined);
    }

    const sums = await entries.dailyAccountTotals(
      userId.value,
      { ...criteria.value, account: account.id },
      drawn.kind.figure === 'balance',
    );
    return accountTrend(drawn.kind, drawn.range, sums);
  };
}
