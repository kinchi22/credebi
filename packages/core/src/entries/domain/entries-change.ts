import {
  domainError,
  err,
  ok,
  type AccountId,
  type DomainError,
  type DomainErrorCode,
  type Result,
} from '@repo/contracts';
import { changesEntry } from './correction';
import { hasBothSides, type EntryDraft } from './entry';

export type EntriesChange = {
  readonly entryDate?: string | undefined;
  readonly title?: string | undefined;
  readonly memo?: string | undefined;
  readonly accountReplacement?: { readonly from: AccountId; readonly to: AccountId } | undefined;
};

export type BothSidesRefusal = DomainError & { readonly meetsOnBothSides: true };

export const isBothSidesRefusal = (error: DomainError): error is BothSidesRefusal => 'meetsOnBothSides' in error;

const onBothSides = (lines: EntryDraft['lines'], account: string): boolean =>
  hasBothSides(lines.filter((line) => line.account === account));

export function editedDraft(entry: EntryDraft, change: EntriesChange): Result<EntryDraft | undefined, BothSidesRefusal> {
  const replaced = change.accountReplacement;
  const lines = entry.lines.map(({ account, side, amount }) => ({
    account: replaced !== undefined && account === replaced.from ? replaced.to : account,
    side,
    amount,
  }));
  if (
    replaced !== undefined &&
    onBothSides(lines, replaced.to) &&
    !onBothSides(entry.lines, replaced.to) &&
    !onBothSides(entry.lines, replaced.from)
  ) {
    return err({
      ...domainError('INVALID_INPUT', `Account "${replaced.to}" would stand on both Sides of the Entry.`),
      meetsOnBothSides: true,
    });
  }
  const draft = {
    entryDate: change.entryDate ?? entry.entryDate,
    title: (change.title ?? entry.title).trim(),
    memo: (change.memo ?? entry.memo).trim(),
    lines,
  };
  return ok(changesEntry(draft, entry) ? draft : undefined);
}

export const isGone = (code: DomainErrorCode): boolean => code === 'NOT_FOUND' || code === 'CONFLICT';
