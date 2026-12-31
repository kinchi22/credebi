import { type DomainErrorCode } from '@repo/contracts';
import { changesEntry } from './correction';
import { type EntryDraft } from './entry';

export type EntriesChange = {
  readonly entryDate?: string | undefined;
  readonly title?: string | undefined;
  readonly memo?: string | undefined;
};

export function editedDraft(entry: EntryDraft, change: EntriesChange): EntryDraft | undefined {
  const draft = {
    entryDate: change.entryDate ?? entry.entryDate,
    title: (change.title ?? entry.title).trim(),
    memo: (change.memo ?? entry.memo).trim(),
    lines: entry.lines.map(({ account, side, amount }) => ({ account, side, amount })),
  };
  return changesEntry(draft, entry) ? draft : undefined;
}

export const isGone = (code: DomainErrorCode): boolean => code === 'NOT_FOUND' || code === 'CONFLICT';
