import { ok, type DomainError, type Language, type Result } from '@repo/contracts';
import { dayOf } from '@repo/core/accounts';
import { createFindOrAddUser, testSignIn } from '@repo/core/auth';
import { type Logger } from '@repo/core/logging';
import { createPostgresSettingsRepository, createPostgresUserRepository } from '@repo/core/server';
import { en } from '../../../apps/web/messages/en';
import { ja } from '../../../apps/web/messages/ja';
import { ko } from '../../../apps/web/messages/ko';
import { type Identifiers } from './identifiers';
import {
  runRecord,
  SCENARIOS,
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

export async function runSeed(
  request: SeedRequest,
  dependencies: SeedDependencies,
): Promise<Result<SeedReport, DomainError>> {
  const target = checkTarget(dependencies.databaseUrl, dependencies.previewHosts);
  if (!target.ok) {
    return target;
  }

  const parameters: RunParameters = {
    scenario: request.scenario,
    version: SCENARIOS[request.scenario].version,
    seed: request.seed,
    referenceDate: request.referenceDate ?? dayOf(dependencies.now()),
    language: request.language,
  };
  const identifier = seedSubject(request.scenario, request.language);
  const outcome = await seedUser(parameters, identifier, dependencies);
  return outcome.ok ? ok({ parameters, identifier, outcome: outcome.value }) : outcome;
}

async function seedUser(
  parameters: RunParameters,
  identifier: string,
  { databaseUrl, logger, identifiers, now }: SeedDependencies,
): Promise<Result<'created' | 'exists', DomainError>> {
  const users = createPostgresUserRepository(databaseUrl, logger);
  const settings = createPostgresSettingsRepository(databaseUrl, logger);
  try {
    const claims = testSignIn(identifier);
    if (!claims.ok) {
      return claims;
    }
    const found = await createFindOrAddUser({
      users,
      settings,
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
    if (!found.value.created) {
      return ok('exists');
    }
    const recorded = await users.updateProfile(found.value.userId, {
      email: claims.value.profile.email,
      name: runRecord(parameters),
    });
    return recorded.ok ? ok('created') : recorded;
  } finally {
    await Promise.all([users.close(), settings.close()]);
  }
}
