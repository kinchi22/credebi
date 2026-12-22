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

export type CurrentField = {
  readonly name: string;
  readonly type: string;
  readonly value: string;
  readonly checked: boolean;
};

const submitsValue = (name: string, type: string, checked: boolean): boolean =>
  name !== '' && (!CHOICE_TYPES.includes(type) || checked);

export const startingEntries = (fields: readonly StartingField[]): FormInput['entries'] =>
  fields
    .filter(({ name, type, defaultChecked }) => submitsValue(name, type, defaultChecked))
    .map(({ name, defaultValue }) => [name, defaultValue] as const);

export const currentEntries = (fields: readonly CurrentField[]): FormInput['entries'] =>
  fields
    .filter(({ name, type, checked }) => submitsValue(name, type, checked))
    .map(({ name, value }) => [name, value] as const);

const withoutDay = (input: FormInput, dayName: string): string =>
  JSON.stringify([
    input.entries.filter(([name]) => name !== dayName),
    input.typed.filter(([name]) => name !== dayName),
    input.chosen,
  ]);

const holdsDay = (input: FormInput, dayName: string, filledDay: string): boolean =>
  input.entries.every(([name, value]) => name !== dayName || value === filledDay) &&
  input.typed.every(([name, digits]) => name !== dayName || digits === digitsOfIsoDay(filledDay));

export const differsBesidesDay = (before: FormInput, current: FormInput, dayName: string): boolean =>
  withoutDay(before, dayName) !== withoutDay(current, dayName);

export const holdsUnsavedInput = (
  fresh: FormInput,
  current: FormInput,
  dayName: string,
  filledDay: string,
): boolean => differsBesidesDay(fresh, current, dayName) || !holdsDay(current, dayName, filledDay);
