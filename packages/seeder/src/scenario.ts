import { languageSchema, type AccountGroupId, type AccountId, type EntryId, type Language } from '@repo/contracts';
import { parseDay } from '@repo/core/accounts';
import { type EdgePart } from './edge-catalog';

export const SCENARIOS = {
  empty: { version: 1 },
  typical: { version: 3 },
  edge: { version: 1 },
  complex: { version: 1 },
  large: { version: 1 },
} as const;

export type ScenarioName = keyof typeof SCENARIOS;

export const isRoutine = (scenario: ScenarioName): boolean => scenario !== 'large';

export type Volume = {
  readonly months: number;
  readonly accounts: number;
  readonly entries: number;
};

export const isScenarioName = (text: string): text is ScenarioName =>
  Object.hasOwn(SCENARIOS, text);

export type RunParameters = {
  readonly scenario: ScenarioName;
  readonly version: number;
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
  readonly volume?: Volume;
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
  const { scenario, version, seed, referenceDate, language, volume } = parsed as Record<string, unknown>;
  const stored = languageSchema.safeParse(language);
  const sized = readVolume(volume);
  return typeof scenario === 'string' &&
    isScenarioName(scenario) &&
    Number.isSafeInteger(version) &&
    Number.isSafeInteger(seed) &&
    typeof referenceDate === 'string' &&
    parseDay(referenceDate).ok &&
    stored.success &&
    (scenario === 'large') === (sized !== undefined)
    ? {
        scenario,
        version: version as number,
        seed: seed as number,
        referenceDate,
        language: stored.data,
        ...(sized === undefined ? {} : { volume: sized }),
      }
    : undefined;
}

function readVolume(value: unknown): Volume | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { months, accounts, entries } = value as Record<string, unknown>;
  return Number.isSafeInteger(months) && Number.isSafeInteger(accounts) && Number.isSafeInteger(entries)
    ? { months: months as number, accounts: accounts as number, entries: entries as number }
    : undefined;
}

export function differences(stored: RunParameters, wanted: RunParameters): readonly string[] {
  const values = (parameters: RunParameters): Readonly<Record<string, string | number | undefined>> => ({
    scenario: parameters.scenario,
    version: parameters.version,
    seed: parameters.seed,
    referenceDate: parameters.referenceDate,
    language: parameters.language,
    ...parameters.volume,
  });
  const before = values(stored);
  const after = values(wanted);
  return Object.keys({ ...before, ...after })
    .filter((key) => before[key] !== after[key])
    .map((key) => `${key}: stored ${String(before[key])}, requested ${String(after[key])}`);
}

export type SeedRequest = {
  readonly reset: boolean;
  readonly part?: EdgePart;
  readonly scenario: ScenarioName;
  readonly seed: number;
  readonly referenceDate: string | undefined;
  readonly language: Language;
  readonly volume?: Volume;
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
