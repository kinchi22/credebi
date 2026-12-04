import { parseArgs } from 'node:util';
import { domainError, err, ok, languageSchema, type DomainError, type Result } from '@repo/contracts';
import {
  isScenarioName,
  SCENARIOS,
  type ScenarioName,
  type SeedReport,
  type SeedRequest,
} from './scenario';

const DEFAULT_SEED = 1;

const USAGE = `Usage: pnpm db:seed <${Object.keys(SCENARIOS).join('|')}> [--seed <integer>] [--date <YYYY-MM-DD>] [--locale <en|ko|ja>] [--reset]\n       pnpm db:seed all [--seed <integer>] [--date <YYYY-MM-DD>] [--reset]`;

const ALL_LANGUAGES = languageSchema.options;

const invalid = (message: string): Result<never, DomainError> =>
  err(domainError('INVALID_INPUT', `${message}\n${USAGE}`));

export function parseRequest(argv: readonly string[]): Result<readonly SeedRequest[], DomainError> {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        seed: { type: 'string' },
        date: { type: 'string' },
        locale: { type: 'string' },
        reset: { type: 'boolean' },
      },
    });
  } catch (error) {
    return invalid(error instanceof Error ? error.message : 'The arguments could not be read.');
  }

  const [scenario, ...rest] = parsed.positionals;
  const all = scenario === 'all';
  if (scenario === undefined || rest.length > 0 || (!all && !isScenarioName(scenario))) {
    return invalid('Name exactly one Scenario, or all.');
  }
  if (all && parsed.values.locale !== undefined) {
    return invalid('all seeds every Language, so it takes no --locale.');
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

  const common = { seed, referenceDate: parsed.values.date, reset: parsed.values.reset === true };
  if (!isScenarioName(scenario)) {
    return ok(
      (Object.keys(SCENARIOS) as ScenarioName[]).flatMap((name) =>
        ALL_LANGUAGES.map((each) => ({ ...common, scenario: name, language: each })),
      ),
    );
  }
  return ok([{ ...common, scenario, language: language.data }]);
}

export function formatReport({ parameters, identifier, outcome }: SeedReport): string {
  const done = {
    created: `Created Seed User ${identifier}.`,
    reset: `Reset Seed User ${identifier} and seeded it again.`,
    exists: `Seed User ${identifier} already exists with these parameters. Nothing was written.`,
  }[outcome];
  return [
    `Scenario: ${parameters.scenario} (version ${String(parameters.version)})`,
    `Seed: ${String(parameters.seed)}`,
    `Reference date: ${parameters.referenceDate}`,
    `Language: ${parameters.language}`,
    done,
    `Sign in through the Test sign-in with the identifier ${identifier}.`,
  ].join('\n');
}
