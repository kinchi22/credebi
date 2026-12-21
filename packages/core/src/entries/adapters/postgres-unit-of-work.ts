import { domainError, err, type DomainError, type Err, type Result } from '@repo/contracts';
import { createDatabase } from '@repo/db';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type UnitOfWork } from '../ports/unit-of-work';
import { postgresEntriesOn, type PostgresExecutor } from './postgres-entry-repository';
import { postgresRequestKeysOn } from './postgres-request-key-repository';

export type PostgresUnitOfWork = UnitOfWork & {
  readonly close: () => Promise<void>;
};

class RolledBack extends Error {
  readonly refusal: Err<DomainError>;

  constructor(refusal: Err<DomainError>) {
    super(refusal.error.message);
    this.refusal = refusal;
  }
}

export type TransactionFailure = {
  readonly event: string;
  readonly logged: string;
  readonly answered: string;
};

export async function inTransaction<T>(
  database: Pick<PostgresExecutor, 'transaction'>,
  logger: Logger,
  failure: TransactionFailure,
  work: (transaction: PostgresExecutor) => Promise<Result<T, DomainError>>,
): Promise<Result<T, DomainError>> {
  try {
    return await database.transaction(async (transaction) => {
      const done = await work(transaction);
      if (!done.ok) {
        throw new RolledBack(done);
      }
      return done;
    });
  } catch (thrown) {
    if (thrown instanceof RolledBack) {
      return thrown.refusal;
    }
    logger.error({ event: failure.event, error: describeError(thrown) }, failure.logged);
    return err(domainError('DEPENDENCY_UNAVAILABLE', failure.answered));
  }
}

const ENTRIES_FAILURE: TransactionFailure = {
  event: 'entries.unit_of_work_failed',
  logged: 'A unit of work on the entries could not commit.',
  answered: 'The change to the entries could not be stored.',
};

export function createPostgresUnitOfWork(
  connectionString: string,
  logger: Logger,
): PostgresUnitOfWork {
  const { database, close } = createDatabase(connectionString);

  return {
    run: (work) =>
      inTransaction(database, logger, ENTRIES_FAILURE, (transaction) =>
        work(postgresEntriesOn(transaction, logger), postgresRequestKeysOn(transaction, logger)),
      ),
    close,
  };
}
