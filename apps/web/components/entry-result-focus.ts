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
