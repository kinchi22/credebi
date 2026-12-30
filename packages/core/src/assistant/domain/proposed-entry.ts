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
import { type AliasedRequest } from './model-request';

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

function replacedBy(
  { replaces }: ModelEntry,
  cardOf: AliasedRequest['cardOf'],
): Result<Pick<ProposedEntry, 'replaces'>, DomainError> {
  if (replaces === undefined) {
    return ok({});
  }
  const card = cardOf.get(replaces);
  if (card?.state !== 'open') {
    return err(
      domainError(
        'INVALID_INPUT',
        `No open Proposed entry has the name "${replaces}". A posted one is never replaced: point the User to Entries.`,
      ),
    );
  }
  return ok({ replaces: card.requestKey });
}

export function proposedEntryOf(
  entry: ModelEntry,
  { accountOf, cardOf }: Pick<AliasedRequest, 'accountOf' | 'cardOf'>,
  accounts: readonly Account[],
  stamp: EntryStamp,
): Result<ProposedEntry, DomainError> {
  const replaced = replacedBy(entry, cardOf);
  if (!replaced.ok) {
    return replaced;
  }
  const draft = draftOf(entry, accountOf);
  if (!draft.ok) {
    return draft;
  }
  const made = makePostedEntry(draft.value, stamp, accounts);
  if (!made.ok) {
    return made;
  }
  const { id, entryDate, title, memo, lines } = made.value;
  return ok({ day: entryDate, title, memo, lines: [...lines], requestKey: id, ...replaced.value });
}
