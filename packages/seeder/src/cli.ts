import { parseArgs } from 'node:util';
import {
  domainError,
  err,
  ok,
  languageSchema,
  type DomainError,
  type Language,
  type Result,
} from '@repo/contracts';
import { parseDay } from '@repo/core/accounts';
import { EDGE_PARTS, formatCatalog } from './edge-catalog';
import { generateEdge } from './edge';
import {
  isScenarioName,
  SCENARIOS,
  type ScenarioName,
  type SeedReport,
  type SeedRequest,
} from './scenario';

const DEFAULT_SEED = 1;

const USAGE = `Usage: pnpm db:seed <${Object.keys(SCENARIOS).join('|')}> [--seed <integer>] [--date <YYYY-MM-DD>] [--locale <en|ko|ja>] [--reset]\n       pnpm db:seed all [--seed <integer>] [--date <YYYY-MM-DD>] [--reset]\n       pnpm db:seed list [--seed <integer>] [--date <YYYY-MM-DD>] [--locale <en|ko|ja>]`;

const ALL_LANGUAGES = languageSchema.options;

const invalid = (message: string): Result<never, DomainError> =>
  err(domainError('INVALID_INPUT', `${message}\n${USAGE}`));

type Options = {
  readonly positionals: readonly string[];
  readonly seed: number;
  readonly date: string | undefined;
  readonly language: Language;
  readonly locale: string | undefined;
  readonly reset: boolean;
};

function readOptions(argv: readonly string[]): Result<Options, DomainError> {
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

  const seedText = parsed.values.seed;
  const seed = seedText === undefined ? DEFAULT_SEED : Number(seedText);
  if (!Number.isSafeInteger(seed) || seedText === '') {
    return invalid('The seed is an integer.');
  }

  const language = languageSchema.safeParse(parsed.values.locale ?? 'en');
  if (!language.success) {
    return invalid('The locale is en, ko or ja.');
  }

  return ok({
    positionals: parsed.positionals,
    seed,
    date: parsed.values.date,
    language: language.data,
    locale: parsed.values.locale,
    reset: parsed.values.reset === true,
  });
}

const requestsFor = (
  scenario: ScenarioName,
  common: Pick<SeedRequest, 'seed' | 'referenceDate' | 'reset'>,
  language: Language,
): SeedRequest[] => [
  { ...common, scenario, language },
  ...(scenario === 'edge'
    ? EDGE_PARTS.map((part) => ({ ...common, scenario, language, part }))
    : []),
];

export function parseRequest(argv: readonly string[]): Result<readonly SeedRequest[], DomainError> {
  const options = readOptions(argv);
  if (!options.ok) {
    return options;
  }
  const { positionals, seed, date, language, locale, reset } = options.value;

  const [scenario, ...rest] = positionals;
  const all = scenario === 'all';
  if (scenario === undefined || rest.length > 0 || (!all && !isScenarioName(scenario))) {
    return invalid('Name exactly one Scenario, or all.');
  }
  if (all && locale !== undefined) {
    return invalid('all seeds every Language, so it takes no --locale.');
  }

  const common = { seed, referenceDate: date, reset };
  if (!isScenarioName(scenario)) {
    return ok(
      (Object.keys(SCENARIOS) as ScenarioName[]).flatMap((name) =>
        ALL_LANGUAGES.flatMap((each) => requestsFor(name, common, each)),
      ),
    );
  }
  return ok(requestsFor(scenario, common, language));
}

export function printCatalog(
  argv: readonly string[],
  today: string,
): Result<string, DomainError> {
  const options = readOptions(argv);
  if (!options.ok) {
    return options;
  }
  const { positionals, seed, date, language, reset } = options.value;
  if (positionals.length > 0 || reset) {
    return invalid('list takes no Scenario and no --reset.');
  }
  const referenceDate = date ?? today;
  const day = parseDay(referenceDate);
  if (!day.ok) {
    return day;
  }
  const generated = generateEdge({ seed, referenceDate, language });
  if (!generated.ok) {
    return generated;
  }
  return ok(
    formatCatalog(
      Object.entries(SCENARIOS).map(([name, { version }]) => [name, version] as const),
      generated.value.cases,
      `Edge Cases Case catalog: ${String(generated.value.cases.length)} Cases, reference date ${referenceDate}, Language ${language}, seed ${String(seed)}`,
    ),
  );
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
