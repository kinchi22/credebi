import { ENTRY_FORM_FIELDS } from '@repo/contracts';
import { differsBesidesDay, type FormInput } from './unsaved-input';

const CHOICE_FIELDS: readonly string[] = [ENTRY_FORM_FIELDS.debitAccount, ENTRY_FORM_FIELDS.creditAccount];

const withoutChoiceFields = (input: FormInput): FormInput => ({
  ...input,
  entries: input.entries.filter(([name]) => !CHOICE_FIELDS.includes(name)),
});

const differs = (before: FormInput, current: FormInput, dayName: string): boolean =>
  differsBesidesDay(withoutChoiceFields(before), withoutChoiceFields(current), dayName);

export const holdsOwnInput = (
  empty: FormInput,
  lastFill: FormInput | undefined,
  current: FormInput,
  dayName: string,
): boolean =>
  differs(empty, current, dayName) && (lastFill === undefined || differs(lastFill, current, dayName));
