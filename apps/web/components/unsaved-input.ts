import { digitsOfIsoDay } from './day-digits';

export type FormInput = {
  readonly entries: readonly (readonly [string, string])[];
  readonly typed: readonly (readonly [string, string])[];
  readonly chosen: readonly string[];
};

export type StartingField = {
  readonly name: string;
  readonly type: string;
  readonly defaultValue: string;
  readonly defaultChecked: boolean;
};

const CHOICE_TYPES: readonly string[] = ['checkbox', 'radio'];

export const startingEntries = (fields: readonly StartingField[]): FormInput['entries'] =>
  fields
    .filter(({ name, type, defaultChecked }) => name !== '' && (!CHOICE_TYPES.includes(type) || defaultChecked))
    .map(({ name, defaultValue }) => [name, defaultValue] as const);

const withoutDay = (input: FormInput, dayName: string): string =>
  JSON.stringify([
    input.entries.filter(([name]) => name !== dayName),
    input.typed.filter(([name]) => name !== dayName),
    input.chosen,
  ]);

const holdsDay = (input: FormInput, dayName: string, filledDay: string): boolean =>
  input.entries.every(([name, value]) => name !== dayName || value === filledDay) &&
  input.typed.every(([name, digits]) => name !== dayName || digits === digitsOfIsoDay(filledDay));

export const holdsUnsavedInput = (
  fresh: FormInput,
  current: FormInput,
  dayName: string,
  filledDay: string,
): boolean => withoutDay(fresh, dayName) !== withoutDay(current, dayName) || !holdsDay(current, dayName, filledDay);

export const joinSentences = (sentences: readonly string[], locale: string): string =>
  sentences.join(locale === 'ja' ? '' : ' ');
