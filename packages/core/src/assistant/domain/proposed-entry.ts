import {
  domainError,
  err,
  ok,
  type AccountId,
  type DomainError,
  type ModelEntry,
  type ProposedEntry,
  type Result,
} from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { makePostedEntry, type EntryDraft, type EntryStamp } from '../../entries/domain/entry';

function draftOf(
  { day, title, memo, lines }: ModelEntry,
  accountOf: ReadonlyMap<string, AccountId>,
): Result<EntryDraft, DomainError> {
  const mapped: EntryDraft['lines'][number][] = [];
  for (const { account, side, amount } of lines) {
    const id = accountOf.get(account);
    if (id === undefined) {
      return err(domainError('INVALID_INPUT', `No Account has the alias "${account}".`));
    }
    mapped.push({ account: id, side, amount });
  }
  return ok({ entryDate: day, title, memo, lines: mapped });
}

export function proposedEntryOf(
  entry: ModelEntry,
  accountOf: ReadonlyMap<string, AccountId>,
  accounts: readonly Account[],
  stamp: EntryStamp,
): Result<ProposedEntry, DomainError> {
  const draft = draftOf(entry, accountOf);
  if (!draft.ok) {
    return draft;
  }
  const made = makePostedEntry(draft.value, stamp, accounts);
  if (!made.ok) {
    return made;
  }
  const { id, entryDate, title, memo, lines } = made.value;
  return ok({ day: entryDate, title, memo, lines: [...lines], requestKey: id });
}
