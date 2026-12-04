import { and, eq, like } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  type DomainError,
  type Language,
  type Result,
  type UserId,
} from '@repo/contracts';
import { dayOf, parseDay } from '@repo/core/accounts';
import { createFindOrAddUser, testSignIn } from '@repo/core/auth';
import { describeError, type Logger } from '@repo/core/logging';
import {
  postgresSettingsOn,
  postgresUsersOn,
  type PostgresExecutor,
} from '@repo/core/server';
import { createDatabase, schema } from '@repo/db';
import { en } from '../../../apps/web/messages/en';
import { ja } from '../../../apps/web/messages/ja';
import { ko } from '../../../apps/web/messages/ko';
import { type Identifiers } from './identifiers';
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
import { checkTarget } from './target-guard';

const STARTING_CHART_COPY = {
  en: en.startingChart,
  ko: ko.startingChart,
  ja: ja.startingChart,
} as const;

const startingChartCopy = (language: Language): (typeof STARTING_CHART_COPY)[Language] =>
  STARTING_CHART_COPY[language];

export type SeedDependencies = {
  readonly databaseUrl: string;
  readonly previewHosts?: readonly string[];
  readonly logger: Logger;
  readonly identifiers: Identifiers;
  readonly now: () => Date;
};

type Stored = { readonly id: UserId; readonly name: string | null };

async function findSeedUser(
  transaction: PostgresExecutor,
  subject: string,
): Promise<Stored | undefined> {
  const [row] = await transaction
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.identities)
    .innerJoin(schema.users, eq(schema.users.id, schema.identities.userId))
    .where(
      and(
        eq(schema.identities.provider, 'test'),
        eq(schema.identities.providerSubject, subject),
        like(schema.identities.providerSubject, `${SEED_SUBJECT_PREFIX}%`),
      ),
    );
  return row === undefined ? undefined : { id: row.id as UserId, name: row.name };
}

class Refused extends Error {
  constructor(readonly refusal: DomainError) {
    super(refusal.message);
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

  if (request.referenceDate !== undefined) {
    const day = parseDay(request.referenceDate);
    if (!day.ok) {
      return day;
    }
  }

  const identifier = seedSubject(request.scenario, request.language);
  const { database, close } = createDatabase(dependencies.databaseUrl);
  try {
    return await database.transaction((transaction) =>
      seedInTransaction(transaction, request, identifier, dependencies),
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

async function seedInTransaction(
  transaction: PostgresExecutor,
  request: SeedRequest,
  identifier: string,
  dependencies: SeedDependencies,
): Promise<Result<SeedReport, DomainError>> {
  const existing = await findSeedUser(transaction, identifier);
  const stored = parseRunRecord(existing?.name ?? null);
  const parameters: RunParameters = {
    scenario: request.scenario,
    version: SCENARIOS[request.scenario].version,
    seed: request.seed,
    referenceDate: request.referenceDate ?? stored?.referenceDate ?? dayOf(dependencies.now()),
    language: request.language,
  };
  const report = (outcome: SeedReport['outcome']) => ok({ parameters, identifier, outcome });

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
    return report('exists');
  }

  if (existing !== undefined) {
    await transaction.delete(schema.users).where(eq(schema.users.id, existing.id));
  }
  const created = await createSeedUser(transaction, parameters, identifier, dependencies);
  if (!created.ok) {
    throw new Refused(created.error);
  }
  return report(existing === undefined ? 'created' : 'reset');
}

async function createSeedUser(
  transaction: PostgresExecutor,
  parameters: RunParameters,
  identifier: string,
  { identifiers, now, logger }: SeedDependencies,
): Promise<Result<void, DomainError>> {
  const claims = testSignIn(identifier);
  if (!claims.ok) {
    return claims;
  }
  const users = postgresUsersOn(transaction, logger);
  const found = await createFindOrAddUser({
    users,
    settings: postgresSettingsOn(transaction, logger),
    startingChartCopy,
    ...identifiers,
    now,
  })(claims.value, {
    language: parameters.language,
    accountsStartOn: parameters.referenceDate,
  });
  if (!found.ok) {
    return found;
  }
  return users.updateProfile(found.value.userId, {
    email: claims.value.profile.email,
    name: runRecord(parameters),
  });
}
