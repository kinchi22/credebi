import { createDatabase } from '@repo/db';
import { postgresBudgetsOn } from '../../budget/adapters/postgres-budget-repository';
import { inTransaction, type TransactionFailure } from '../../entries/adapters/postgres-unit-of-work';
import { postgresEntryTemplatesOn } from '../../entry-templates/adapters/postgres-entry-template-repository';
import { type Logger } from '../../logging/ports/logger';
import { type AccountRemovalUnitOfWork } from '../ports/account-removal-unit-of-work';
import { postgresAccountsOn } from './postgres-account-repository';

export type PostgresAccountRemovalUnitOfWork = AccountRemovalUnitOfWork & {
  readonly close: () => Promise<void>;
};

const REMOVAL_FAILURE: TransactionFailure = {
  event: 'accounts.removal_unit_of_work_failed',
  logged: 'The removal of an Account could not commit.',
  answered: 'The Account could not be removed.',
};

export function createPostgresAccountRemovalUnitOfWork(
  connectionString: string,
  logger: Logger,
): PostgresAccountRemovalUnitOfWork {
  const { database, close } = createDatabase(connectionString);

  return {
    run: (work) =>
      inTransaction(database, logger, REMOVAL_FAILURE, (transaction) =>
        work(
          postgresAccountsOn(transaction, logger),
          postgresEntryTemplatesOn(transaction, logger),
          postgresBudgetsOn(transaction, logger),
        ),
      ),
    close,
  };
}
