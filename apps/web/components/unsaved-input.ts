import { digitsOfIsoDay } from './day-digits';

export type FormInput = {
  readonly entries: readonly (readonly [string, string])[];
  readonly typed: readonly (readonly [string, string])[];
  readonly chosen: readonly string[];
};

export const NOTHING_TYPED: FormInput = { entries: [], typed: [], chosen: [] };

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
