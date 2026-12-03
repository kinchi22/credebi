import { parseArgs } from 'node:util';
import { domainError, err, ok, languageSchema, type DomainError, type Result } from '@repo/contracts';
import { isScenarioName, SCENARIOS, type SeedReport, type SeedRequest } from './scenario';

const DEFAULT_SEED = 1;

const USAGE = `Usage: pnpm db:seed <${Object.keys(SCENARIOS).join('|')}> [--seed <integer>] [--date <YYYY-MM-DD>] [--locale <en|ko|ja>]`;

const invalid = (message: string): Result<never, DomainError> =>
  err(domainError('INVALID_INPUT', `${message}\n${USAGE}`));

export function parseRequest(argv: readonly string[]): Result<SeedRequest, DomainError> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        seed: { type: 'string' },
        date: { type: 'string' },
        locale: { type: 'string' },
      },
    });
  } catch (error) {
    return invalid(error instanceof Error ? error.message : 'The arguments could not be read.');
  }

  const [scenario, ...rest] = parsed.positionals;
  if (scenario === undefined || rest.length > 0 || !isScenarioName(scenario)) {
    return invalid('Name exactly one Scenario.');
  }

  const seedText = parsed.values.seed;
  const seed = seedText === undefined ? DEFAULT_SEED : Number(seedText);
  if (!Number.isSafeInteger(seed) || seedText === '') {
    return invalid('The seed is an integer.');
  }

  const language = languageSchema.safeParse(parsed.values.locale ?? 'en');
  if (!language.success) {
    return invalid('The locale is en, ko or ja.');
  }

  return ok({ scenario, seed, referenceDate: parsed.values.date, language: language.data });
}

export function formatReport({ parameters, identifier, outcome }: SeedReport): string {
  const done =
    outcome === 'created'
      ? `Created Seed User ${identifier}.`
      : `Seed User ${identifier} already exists. Nothing was written.`;
  return [
    `Scenario: ${parameters.scenario} (version ${String(parameters.version)})`,
    `Seed: ${String(parameters.seed)}`,
    `Reference date: ${parameters.referenceDate}`,
    `Language: ${parameters.language}`,
    done,
    `Sign in through the Test sign-in with the identifier ${identifier}.`,
  ].join('\n');
}
