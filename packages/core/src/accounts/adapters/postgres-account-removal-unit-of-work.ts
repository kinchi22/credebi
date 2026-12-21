import { domainError, err, type DomainError, type Err } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { postgresEntryTemplatesOn } from '../../entry-templates/adapters/postgres-entry-template-repository';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type AccountRemovalUnitOfWork } from '../ports/account-removal-unit-of-work';
import { postgresAccountsOn } from './postgres-account-repository';

export type PostgresAccountRemovalUnitOfWork = AccountRemovalUnitOfWork & {
  readonly close: () => Promise<void>;
};

class RolledBack extends Error {
  readonly refusal: Err<DomainError>;

  constructor(refusal: Err<DomainError>) {
    super(refusal.error.message);
    this.refusal = refusal;
  }
}

export function createPostgresAccountRemovalUnitOfWork(
  connectionString: string,
  logger: Logger,
): PostgresAccountRemovalUnitOfWork {
  const { database, close } = createDatabase(connectionString);

  return {
    run: async (work) => {
      try {
        return await database.transaction(async (transaction) => {
          const done = await work(
            postgresAccountsOn(transaction, logger),
            postgresEntryTemplatesOn(transaction, logger),
          );
          if (!done.ok) {
            throw new RolledBack(done);
          }
          return done;
        });
      } catch (thrown) {
        if (thrown instanceof RolledBack) {
          return thrown.refusal;
        }
        logger.error(
          { event: 'accounts.removal_unit_of_work_failed', error: describeError(thrown) },
          'The removal of an Account could not commit.',
        );
        return err(domainError('DEPENDENCY_UNAVAILABLE', 'The Account could not be removed.'));
      }
    },
    close,
  };
}
