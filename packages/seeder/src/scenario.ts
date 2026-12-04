import { languageSchema, type AccountGroupId, type AccountId, type EntryId, type Language } from '@repo/contracts';
import { parseDay } from '@repo/core/accounts';
import { type EdgePart } from './edge-catalog';

export const SCENARIOS = {
  empty: { version: 1 },
  typical: { version: 3 },
  edge: { version: 1 },
} as const;

export type ScenarioName = keyof typeof SCENARIOS;

export const isScenarioName = (text: string): text is ScenarioName =>
  Object.hasOwn(SCENARIOS, text);

export type RunParameters = {
  readonly scenario: ScenarioName;
  readonly version: number;
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
};

export const SEED_SUBJECT_PREFIX = 'seed-';

export const seedSubject = (scenario: ScenarioName, language: Language, part?: EdgePart): string =>
  `${SEED_SUBJECT_PREFIX}${scenario}-${part === undefined ? '' : `${part}-`}${language}`;

export const runRecord = (parameters: RunParameters): string => JSON.stringify(parameters);

export function parseRunRecord(text: string | null): RunParameters | undefined {
  if (text === null) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return undefined;
  }
  const { scenario, version, seed, referenceDate, language } = parsed as Record<string, unknown>;
  const stored = languageSchema.safeParse(language);
  return typeof scenario === 'string' &&
    isScenarioName(scenario) &&
    Number.isSafeInteger(version) &&
    Number.isSafeInteger(seed) &&
    typeof referenceDate === 'string' &&
    parseDay(referenceDate).ok &&
    stored.success
    ? { scenario, version: version as number, seed: seed as number, referenceDate, language: stored.data }
    : undefined;
}

export function differences(stored: RunParameters, wanted: RunParameters): readonly string[] {
  return (['scenario', 'version', 'seed', 'referenceDate', 'language'] as const)
    .filter((key) => stored[key] !== wanted[key])
    .map((key) => `${key}: stored ${String(stored[key])}, requested ${String(wanted[key])}`);
}

export type SeedRequest = {
  readonly reset: boolean;
  readonly part?: EdgePart;
  readonly scenario: ScenarioName;
  readonly seed: number;
  readonly referenceDate: string | undefined;
  readonly language: Language;
};

export type StoredId = AccountGroupId | AccountId | EntryId;

export type StoredIds = ReadonlyMap<StoredId, StoredId>;

type ReportOf = {
  readonly parameters: RunParameters;
  readonly identifier: string;
};

export type SeedReport =
  | (ReportOf & { readonly outcome: 'exists' })
  | (ReportOf & { readonly outcome: 'created' | 'reset'; readonly ids: StoredIds });
