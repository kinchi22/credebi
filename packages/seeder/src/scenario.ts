import { type Language } from '@repo/contracts';

export const SCENARIOS = { empty: { version: 1 } } as const;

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

export const seedSubject = (scenario: ScenarioName, language: Language): string =>
  `seed-${scenario}-${language}`;

export const runRecord = (parameters: RunParameters): string => JSON.stringify(parameters);

export type SeedRequest = {
  readonly scenario: ScenarioName;
  readonly seed: number;
  readonly referenceDate: string | undefined;
  readonly language: Language;
};

export type SeedReport = {
  readonly parameters: RunParameters;
  readonly identifier: string;
  readonly outcome: 'created' | 'exists';
};
