import { type DeleteAccountInput, type DomainError, type Result } from '@repo/contracts';
import { type AuthContext } from '../../auth/domain/auth-context';
import { findAccount, type Account } from '../domain/account';
import { accountInUse } from '../domain/removal';
import { type AccountRemovalUnitOfWork } from '../ports/account-removal-unit-of-work';
import { type AccountRepository } from '../ports/account-repository';
import { changeChart } from './change-chart';

export type DeleteAccountDependencies = {
  readonly accounts: AccountRepository;
  readonly unitOfWork: AccountRemovalUnitOfWork;
  readonly now: () => Date;
};

export type DeleteAccount = (
  auth: AuthContext,
  input: DeleteAccountInput,
) => Promise<Result<Account, DomainError>>;

export function createDeleteAccount({
  accounts,
  unitOfWork,
  now,
}: DeleteAccountDependencies): DeleteAccount {
  return (auth, { id }) =>
    changeChart(
      accounts,
      auth,
      (chart) => findAccount(chart, id),
      (owner, account) =>
        unitOfWork.run(async (inWork, templates) => {
          const removal = await inWork.removeAccount(owner, account.id, now());
          if (!removal.ok) {
            return removal;
          }
          return removal.value === 'refused'
            ? accountInUse(account)
            : templates.clearAccount(owner, account.id);
        }),
    );
}
