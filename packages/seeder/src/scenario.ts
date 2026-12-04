import { languageSchema, type AccountGroupId, type AccountId, type EntryId, type Language } from '@repo/contracts';
import { parseDay } from '@repo/core/accounts';
import { type EdgePart } from './edge-catalog';
import { readVolume, type Volume } from './volume';

type ScenarioTraits = {
  readonly version: number;
  readonly routine: boolean;
  readonly sized: boolean;
};

export const SCENARIOS = {
  empty: { version: 1, routine: true, sized: false },
  typical: { version: 3, routine: true, sized: false },
  edge: { version: 1, routine: true, sized: false },
  complex: { version: 1, routine: true, sized: false },
  large: { version: 1, routine: false, sized: true },
} as const satisfies Readonly<Record<string, ScenarioTraits>>;

export type ScenarioName = keyof typeof SCENARIOS;

export type { Volume };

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

const isWhole = (value: unknown): value is number => Number.isSafeInteger(value);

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
  const scenario: unknown = Reflect.get(parsed, 'scenario');
  const version: unknown = Reflect.get(parsed, 'version');
  const seed: unknown = Reflect.get(parsed, 'seed');
  const referenceDate: unknown = Reflect.get(parsed, 'referenceDate');
  const language = languageSchema.safeParse(Reflect.get(parsed, 'language'));
  const volume = readVolume(Reflect.get(parsed, 'volume'));
  if (
    typeof scenario !== 'string' ||
    !isScenarioName(scenario) ||
    !isWhole(version) ||
    !isWhole(seed) ||
    typeof referenceDate !== 'string' ||
    !parseDay(referenceDate).ok ||
    !language.success ||
    SCENARIOS[scenario].sized !== (volume !== undefined)
  ) {
    return undefined;
  }
  return {
    scenario,
    version,
    seed,
    referenceDate,
    language: language.data,
    ...(volume === undefined ? {} : { volume }),
  };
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
