import { eq } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type DomainError,
  type Result,
  type UserId,
} from '@repo/contracts';
import { dayOf, parseDay } from '@repo/core/accounts';
import { createFindOrAddUser, testSignIn, type User } from '@repo/core/auth';
import { describeError, type Logger } from '@repo/core/logging';
import {
  postgresSettingsOn,
  postgresUsersOn,
  type PostgresExecutor,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { type EdgePart } from './edge-catalog';
import { type LogicalBooks } from './books';
import { generateBooks } from './generate';
import { recordIdentifiers, type IssuedIds, type Identifiers } from './identifiers';
import {
  differences,
  parseRunRecord,
  runRecord,
  SCENARIOS,
  SEED_SUBJECT_PREFIX,
  seedSubject,
  type RunParameters,
  type SeedReport,
  type SeedRequest,
} from './scenario';
import { startingChartCopy } from './starting-copy';
import { checkScenarioTarget, checkTarget } from './target-guard';
import { writeBooks, type Scope } from './writer';

export type SeedDependencies = {
  readonly databaseUrl: string;
  readonly previewHosts?: readonly string[];
  readonly logger: Logger;
  readonly identifiers: Identifiers;
  readonly now: () => Date;
};

async function findSeedUser(
  transaction: PostgresExecutor,
  subject: string,
  logger: Logger,
): Promise<User | undefined> {
  if (!subject.startsWith(SEED_SUBJECT_PREFIX)) {
    return undefined;
  }
  const found = await postgresUsersOn(transaction, logger).findByIdentity({
    provider: 'test',
    subject,
  });
  if (!found.ok) {
    throw new Refused(found.error);
  }
  return found.value;
}

class Refused extends Error {
  readonly refusal: DomainError;

  constructor(refusal: DomainError) {
    super(refusal.message);
    this.refusal = refusal;
  }
}

export async function runSeed(
  request: SeedRequest,
  dependencies: SeedDependencies,
): Promise<Result<SeedReport, DomainError>> {
  const target = checkTarget(dependencies.databaseUrl, dependencies.previewHosts);
  if (!target.ok) {
    return target;
  }
  const allowed = checkScenarioTarget(request.scenario, target.value);
  if (!allowed.ok) {
    return allowed;
  }

  if (request.referenceDate !== undefined) {
    const day = parseDay(request.referenceDate);
    if (!day.ok) {
      return day;
    }
  }

  const identifier = seedSubject(request.scenario, request.language, request.part);
  const { database, close } = createDatabase(dependencies.databaseUrl);
  try {
    return SCENARIOS[request.scenario].sized
      ? await seedUser((work) => database.transaction(work), request, identifier, dependencies)
      : await database.transaction((transaction) =>
          seedUser((work) => work(transaction), request, identifier, dependencies),
        );
  } catch (error) {
    if (error instanceof Refused) {
      return err(error.refusal);
    }
    dependencies.logger.error({ event: 'seeder.run_failed', error: describeError(error) }, 'The Seed User could not be stored.');
    return err(domainError('DEPENDENCY_UNAVAILABLE', 'The Seed User could not be stored.'));
  } finally {
    await close();
  }
}

type Opened =
  | { readonly kind: 'exists'; readonly report: SeedReport }
  | {
      readonly kind: 'opened';
      readonly outcome: 'created' | 'reset';
      readonly parameters: RunParameters;
      readonly userId: UserId;
      readonly email: string;
      readonly books: LogicalBooks;
      readonly issued: IssuedIds;
    };

async function seedUser(
  scope: Scope,
  request: SeedRequest,
  identifier: string,
  dependencies: SeedDependencies,
): Promise<Result<SeedReport, DomainError>> {
  const opened = await scope((executor) => openSeedUser(executor, request, identifier, dependencies));
  if (!opened.ok) {
    return opened;
  }
  if (opened.value.kind === 'exists') {
    return ok(opened.value.report);
  }
  const { outcome, parameters, userId, email, books, issued } = opened.value;
  const written = await writeBooks(scope, userId, books, dependencies.identifiers, issued, dependencies.logger);
  if (!written.ok) {
    throw new Refused(written.error);
  }
  const recorded = await scope((executor) =>
    postgresUsersOn(executor, dependencies.logger).updateProfile(userId, {
      email,
      name: runRecord(parameters),
    }),
  );
  if (!recorded.ok) {
    throw new Refused(recorded.error);
  }
  return ok<SeedReport>({ parameters, identifier, outcome, ids: written.value });
}

async function openSeedUser(
  transaction: PostgresExecutor,
  request: SeedRequest,
  identifier: string,
  dependencies: SeedDependencies,
): Promise<Result<Opened, DomainError>> {
  const existing = await findSeedUser(transaction, identifier, dependencies.logger);
  const stored = parseRunRecord(existing?.name ?? null);
  const parameters: RunParameters = {
    scenario: request.scenario,
    version: SCENARIOS[request.scenario].version,
    seed: request.seed,
    referenceDate: request.referenceDate ?? stored?.referenceDate ?? dayOf(dependencies.now()),
    language: request.language,
    ...(request.volume === undefined ? {} : { volume: request.volume }),
  };

  if (existing !== undefined && !request.reset) {
    if (stored === undefined) {
      return err(
        domainError(
          'CONFLICT',
          `Seed User ${identifier} is incomplete: it has no run record. Nothing was written. Rerun with --reset to seed it again.`,
        ),
      );
    }
    const different = differences(stored, parameters);
    if (different.length > 0) {
      return err(
        domainError(
          'CONFLICT',
          `Seed User ${identifier} was seeded with other parameters. Nothing was written. Rerun with --reset to seed it again.\n${different.join('\n')}`,
        ),
      );
    }
    return ok({ kind: 'exists', report: { parameters, identifier, outcome: 'exists' } });
  }

  if (existing !== undefined) {
    await transaction.delete(schema.users).where(eq(schema.users.id, existing.id));
  }
  const created = await createSeedUser(transaction, parameters, identifier, request.part, dependencies);
  if (!created.ok) {
    throw new Refused(created.error);
  }
  return ok({
    kind: 'opened',
    outcome: existing === undefined ? 'created' : 'reset',
    parameters,
    ...created.value,
  });
}

async function createSeedUser(
  transaction: PostgresExecutor,
  parameters: RunParameters,
  identifier: string,
  part: EdgePart | undefined,
  { identifiers, now, logger }: SeedDependencies,
): Promise<
  Result<
    { readonly userId: UserId; readonly email: string; readonly books: LogicalBooks; readonly issued: IssuedIds },
    DomainError
  >
> {
  const claims = testSignIn(identifier);
  if (!claims.ok) {
    return claims;
  }
  const books = generateBooks(parameters, part);
  if (!books.ok) {
    return books;
  }
  const recording = recordIdentifiers(identifiers);
  const found = await createFindOrAddUser({
    users: postgresUsersOn(transaction, logger),
    settings: postgresSettingsOn(transaction, logger),
    startingChartCopy,
    ...recording.identifiers,
    now,
  })(claims.value, {
    language: parameters.language,
    accountsStartOn: books.value.startsOn,
  });
  if (!found.ok) {
    return found;
  }
  return ok({
    userId: found.value.userId,
    email: claims.value.profile.email,
    books: books.value,
    issued: recording.issued,
  });
}
