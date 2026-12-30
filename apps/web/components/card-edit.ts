import { accountsIn, parseEntryForm, type ChartOutput, type EntryId, type ProposedEntry, type SubmittedFields } from '@repo/contracts';
import { makePostedEntry } from '@repo/core/entries';
import { sumMoney } from '@repo/core/money';
import { type EntryFormState } from './entry-form-answer';
import { type EditableEntry } from './entry-lines';

export function editableCard({ day, title, memo, lines }: ProposedEntry): EditableEntry {
  const total = sumMoney(lines.filter((line) => line.side === 'debit').map((line) => line.amount));
  if (!total.ok) {
    throw new Error(total.error.message);
  }
  return { entryDate: day, title, memo, lines: [...lines], total: total.value };
}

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
  const made = makePostedEntry(draft.value, { id: card.requestKey as EntryId, createdAt: stamp, enteredAt: stamp }, accounts);
  if (!made.ok) {
    return { answer: { outcome: 'rejected', code: made.error.code } };
  }
  const { entryDate, title, memo, lines } = made.value;
  return { answer: { outcome: 'saved' }, edited: { ...card, day: entryDate, title, memo, lines: [...lines] } };
}
