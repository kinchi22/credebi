import { domainError, type DomainError, type RefusedEntry } from '@repo/contracts';

export type EntriesRefusal = DomainError & { readonly refused: readonly RefusedEntry[] };

export const entriesRefusal = (
  refused: readonly RefusedEntry[],
  done: 'deleted' | 'edited',
): EntriesRefusal => ({
  ...domainError('CONFLICT', `${String(refused.length)} of the entries cannot be ${done}.`),
  refused,
});

export const isEntriesRefusal = (error: DomainError | EntriesRefusal): error is EntriesRefusal =>
  'refused' in error;
