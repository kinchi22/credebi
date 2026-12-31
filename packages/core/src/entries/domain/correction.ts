import { domainError, err, ok, type DomainError, type EntryId, type Result } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { makePostedEntry, type Entry, type EntryDraft } from './entry';
import { makeReversal, type Reversal } from './reversal';

const linesKey = (lines: EntryDraft['lines']): string =>
  JSON.stringify(lines.map((line) => [line.account, line.side, line.amount]));

export function changesEntry(draft: EntryDraft, entry: EntryDraft): boolean {
  return (
    draft.entryDate !== entry.entryDate ||
    draft.title.trim() !== entry.title ||
    draft.memo.trim() !== entry.memo ||
    linesKey(draft.lines) !== linesKey(entry.lines)
  );
}

export type Correction = {
  readonly reversal: Reversal;
  readonly replacement: Entry;
};

export type CorrectionIds = {
  readonly replacement: EntryId;
  readonly reversal: EntryId;
};

export function makeCorrection(
  entry: Entry,
  draft: EntryDraft,
  ids: CorrectionIds,
  createdAt: Date,
  accounts: readonly Account[],
): Result<Correction, DomainError> {
  if (!changesEntry(draft, entry)) {
    return err(domainError('INVALID_INPUT', 'A Correction must change the Entry.'));
  }
  const replacement = makePostedEntry(
    draft,
    { id: ids.replacement, createdAt, enteredAt: entry.enteredAt },
    accounts,
  );
  if (!replacement.ok) {
    return replacement;
  }
  const reversal = makeReversal(entry, { id: ids.reversal, createdAt, enteredAt: createdAt });
  return ok({ reversal, replacement: replacement.value });
}
