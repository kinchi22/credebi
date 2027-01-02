import { type EntryId } from '@repo/contracts';
import type { EntryDeletion } from './delete-entry';
import { type EntryFormState } from './entry-form-answer';
import { neighbouringRow } from './neighbouring-row';

export type EntryResult<Id> = { readonly id: Id; readonly replacement?: Id | undefined };

export type EntryFocus<Id> = { readonly to: 'row'; readonly id: Id } | { readonly to: 'heading' };

export function focusAfterResult<Id>(
  before: readonly Id[],
  after: readonly Id[],
  { id, replacement }: EntryResult<Id>,
): EntryFocus<Id> | undefined {
  if (after.includes(id)) return undefined;
  const next = after.find((row) => row === replacement) ?? neighbouringRow(before, after, id);
  return next === undefined ? { to: 'heading' } : { to: 'row', id: next };
}

export function editedResult(id: EntryId, answer: EntryFormState): EntryResult<EntryId> | undefined {
  if (answer.outcome !== 'saved' || answer.entryId === undefined || answer.entryId === id) return undefined;
  return { id, replacement: answer.entryId };
}

export function deletedResult(id: EntryId, answer: EntryDeletion): EntryResult<EntryId> | undefined {
  return answer.outcome === 'deleted' ? { id } : undefined;
}
