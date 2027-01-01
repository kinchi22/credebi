import { ok, type DomainError, type Result } from '@repo/contracts';
import { accountNames } from '../../accounts/domain/account';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { accountTrend, trendKind, trendRange, type AccountTrend, type UndrawnAccountTrend } from '../domain/account-trend';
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
    const range = trendRange(criteria.value);
    if (account === undefined || range === undefined) {
      return ok(undefined);
    }

    const kind = trendKind(account.accountType, criteria.value);
    const sums = await entries.dailyAccountTotals(
      userId.value,
      { ...criteria.value, account: account.id },
      kind.figure === 'balance',
    );
    return accountTrend(kind, range, sums);
  };
}
