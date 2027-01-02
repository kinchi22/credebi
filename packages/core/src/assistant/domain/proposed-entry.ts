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
import { isInactiveRefusal } from '../../accounts/domain/active-period';
import { makePostedEntry, type EntryDraft, type EntryStamp } from '../../entries/domain/entry';
import { type AliasedCard, type AliasedRequest } from './model-request';

type ReplacingEntry = Extract<ModelEntry, { readonly replaces: string }>;

type GivenLines = NonNullable<ReplacingEntry['lines']>;

const replacesACard = (entry: ModelEntry): entry is ReplacingEntry => 'replaces' in entry;

function linesOf(
  lines: GivenLines,
  accountOf: ReadonlyMap<string, AccountId>,
): Result<EntryDraft['lines'], DomainError> {
  const mapped: EntryDraft['lines'][number][] = [];
  for (const { account, side, amount } of lines) {
    const id = accountOf.get(account);
    if (id === undefined) {
      return err(domainError('INVALID_INPUT', `No Account has the alias "${account}".`));
    }
    mapped.push({ account: id, side, amount });
  }
  return ok(mapped);
}

export function checkReplacements(entries: readonly ModelEntry[]): Result<void, DomainError> {
  const named = entries.filter(replacesACard).map(({ replaces }) => replaces);
  return new Set(named).size === named.length
    ? ok(undefined)
    : err(domainError('INVALID_INPUT', 'Only one new entry takes the place of a Proposed entry.'));
}

function openCard(name: string, cardOf: AliasedRequest['cardOf']): Result<AliasedCard, DomainError> {
  const card = cardOf.get(name);
  if (card?.state !== 'open') {
    return err(
      domainError(
        'INVALID_INPUT',
        `No open Proposed entry has the name "${name}". A posted one is never replaced: point the User to Entries.`,
      ),
    );
  }
  return ok(card);
}

const sameLines = (one: EntryDraft['lines'], other: EntryDraft['lines']): boolean => {
  const written = (lines: EntryDraft['lines']): string =>
    lines
      .map(({ account, side, amount }) => `${side} ${account} ${String(amount)}`)
      .sort()
      .join();
  return written(one) === written(other);
};

const changesNothing = (draft: EntryDraft, card: AliasedCard): boolean =>
  draft.entryDate === card.day &&
  draft.title.trim() === card.title.trim() &&
  draft.memo.trim() === card.memo.trim() &&
  sameLines(draft.lines, card.lines);

function draftOfReplacing(
  { replaces, day, title, memo, lines }: ReplacingEntry,
  card: AliasedCard,
  accountOf: ReadonlyMap<string, AccountId>,
): Result<EntryDraft, DomainError> {
  const given = lines === undefined ? ok(card.lines) : linesOf(lines, accountOf);
  if (!given.ok) {
    return given;
  }
  const draft = {
    entryDate: day ?? card.day,
    title: title ?? card.title,
    memo: memo ?? card.memo,
    lines: given.value,
  };
  return changesNothing(draft, card)
    ? err(
        domainError(
          'INVALID_INPUT',
          `This changes nothing on card "${replaces}". Give what the User asks to change, or, when the card already has it, propose no entry for it.`,
        ),
      )
    : ok(draft);
}

function draftOfNew(
  { day, title, memo, lines }: Exclude<ModelEntry, ReplacingEntry>,
  accountOf: ReadonlyMap<string, AccountId>,
): Result<EntryDraft, DomainError> {
  const mapped = linesOf(lines, accountOf);
  return mapped.ok ? ok({ entryDate: day, title, memo, lines: mapped.value }) : mapped;
}

function adviceOn(refusal: DomainError, { replaces, day, title, memo, lines }: ReplacingEntry): DomainError {
  const card = `card "${replaces}"`;
  const advised = (message: string): DomainError => domainError(refusal.code, message);
  if (refusal.code === 'TITLE_TOO_LONG') {
    return title === undefined ? advised(`${refusal.message} It is the Title of ${card}: give a shorter title.`) : refusal;
  }
  if (refusal.code === 'MEMO_TOO_LONG') {
    return memo === undefined ? advised(`${refusal.message} It is the memo of ${card}: give a shorter memo.`) : refusal;
  }
  if (lines === undefined) {
    const why = isInactiveRefusal(refusal) ? 'An Account of theirs is not active on that day.' : refusal.message;
    return advised(
      `The lines of ${card} cannot be kept. ${why} Give all the lines, with Accounts given, or tell the User why not.`,
    );
  }
  return day === undefined && isInactiveRefusal(refusal)
    ? advised(`${refusal.message} That is the day of ${card}: give a day on which the Accounts are active.`)
    : refusal;
}

function madeFrom(
  draft: EntryDraft,
  requestKey: string,
  accounts: readonly Account[],
  stamp: EntryStamp,
): Result<ProposedEntry, DomainError> {
  const made = makePostedEntry(draft, stamp, accounts);
  if (!made.ok) {
    return made;
  }
  const { entryDate, title, memo, lines } = made.value;
  return ok({ day: entryDate, title, memo, lines: [...lines], requestKey });
}

const unknownAccount = (draft: EntryDraft, accounts: readonly Account[]): boolean =>
  draft.lines.some((line) => accounts.every((account) => account.id !== line.account));

export function proposedEntryOf(
  entry: ModelEntry,
  { accountOf, cardOf }: Pick<AliasedRequest, 'accountOf' | 'cardOf'>,
  accounts: readonly Account[],
  stamp: EntryStamp,
): Result<ProposedEntry, DomainError> {
  if (!replacesACard(entry)) {
    const draft = draftOfNew(entry, accountOf);
    return draft.ok ? madeFrom(draft.value, stamp.id, accounts, stamp) : draft;
  }
  const card = openCard(entry.replaces, cardOf);
  if (!card.ok) {
    return card;
  }
  const draft = draftOfReplacing(entry, card.value, accountOf);
  if (!draft.ok) {
    return draft;
  }
  if (unknownAccount(draft.value, accounts)) {
    return err(adviceOn(domainError('INVALID_INPUT', 'They name an Account that is not in the books.'), entry));
  }
  const made = madeFrom(draft.value, card.value.requestKey, accounts, stamp);
  return made.ok ? made : err(adviceOn(made.error, entry));
}
