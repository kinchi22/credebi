import {
  accountsIn,
  entryIdSchema,
  parseEntryForm,
  type ChartOutput,
  type Money,
  type ProposedEntry,
  type SubmittedFields,
} from '@repo/contracts';
import { makePostedEntry } from '@repo/core/entries';
import { sumMoney } from '@repo/core/money';
import { type EntryFormState } from './entry-form-answer';
import { linesOn, type EditableEntry } from './entry-lines';

const UNSTORED = entryIdSchema.parse('00000000-0000-7000-8000-000000000000');

export function totalOf(lines: ProposedEntry['lines']): Money {
  const total = sumMoney(linesOn({ lines }, 'debit').map((line) => line.amount));
  if (!total.ok) {
    throw new Error(total.error.message);
  }
  return total.value;
}

export const editableCard = ({ day, title, memo, lines }: ProposedEntry): EditableEntry => ({
  entryDate: day,
  title,
  memo,
  lines: [...lines],
  total: totalOf(lines),
});

export type CardEdit = {
  readonly answer: EntryFormState;
  readonly edited?: ProposedEntry;
};

export function cardEditOf(card: ProposedEntry, fields: SubmittedFields, chart: ChartOutput): CardEdit {
  const draft = parseEntryForm(fields);
  if (!draft.ok) {
    return { answer: { outcome: 'rejected', code: draft.error.code } };
  }
  const accounts = accountsIn(chart).map((account, position) => ({ ...account, position }));
  const stamp = new Date(0);
  const made = makePostedEntry(draft.value, { id: UNSTORED, createdAt: stamp, enteredAt: stamp }, accounts);
  if (!made.ok) {
    return { answer: { outcome: 'rejected', code: made.error.code } };
  }
  const { entryDate, title, memo, lines } = made.value;
  return { answer: { outcome: 'saved' }, edited: { ...card, day: entryDate, title, memo, lines: [...lines] } };
}
