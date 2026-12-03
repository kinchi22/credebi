import { ok, type DomainError, type Language, type Result } from '@repo/contracts';
import { dayOf, parseDay, startingChart, type StartingChartCopy } from '@repo/core/accounts';
import { testSignIn } from '@repo/core/auth';
import { type Logger } from '@repo/core/logging';
import { createPostgresUserRepository } from '@repo/core/server';
import { DEFAULT_SETTINGS } from '@repo/core/settings';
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

const STARTING_CHART_COPY: Readonly<Record<Language, StartingChartCopy>> = {
  en: en.startingChart,
  ko: ko.startingChart,
  ja: ja.startingChart,
};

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
  const target =
    dependencies.previewHosts === undefined
      ? checkTarget(dependencies.databaseUrl)
      : checkTarget(dependencies.databaseUrl, dependencies.previewHosts);
  if (!target.ok) {
    return target;
  }

  const referenceDate = resolveReferenceDate(request.referenceDate, dependencies.now);
  if (!referenceDate.ok) {
    return referenceDate;
  }

  const parameters: RunParameters = {
    scenario: request.scenario,
    version: SCENARIOS[request.scenario].version,
    seed: request.seed,
    referenceDate: referenceDate.value,
    language: request.language,
  };
  const identifier = seedSubject(request.scenario, request.language);
  const outcome = await seedUser(parameters, identifier, dependencies);
  return outcome.ok ? ok({ parameters, identifier, outcome: outcome.value }) : outcome;
}

function resolveReferenceDate(
  requested: string | undefined,
  now: () => Date,
): Result<string, DomainError> {
  return requested === undefined ? ok(dayOf(now())) : parseDay(requested);
}

async function seedUser(
  parameters: RunParameters,
  identifier: string,
  { databaseUrl, logger, identifiers, now }: SeedDependencies,
): Promise<Result<'created' | 'exists', DomainError>> {
  const users = createPostgresUserRepository(databaseUrl, logger);
  try {
    const claims = testSignIn(identifier);
    if (!claims.ok) {
      return claims;
    }
    const { identity, profile } = claims.value;

    const found = await users.findByIdentity(identity);
    if (!found.ok) {
      return found;
    }
    if (found.value !== undefined) {
      return ok('exists');
    }

    const user = { id: identifiers.newUserId(), ...profile, createdAt: now() };
    const chart = startingChart(
      parameters.referenceDate,
      STARTING_CHART_COPY[parameters.language],
      identifiers,
    );
    const added = await users.add(user, identity, chart, {
      ...DEFAULT_SETTINGS,
      language: parameters.language,
    });
    if (!added.ok) {
      return added;
    }

    const recorded = await users.updateProfile(user.id, {
      email: profile.email,
      name: runRecord(parameters),
    });
    return recorded.ok ? ok('created') : recorded;
  } finally {
    await users.close();
  }
}
