import {
  domainError,
  err,
  ok,
  type AccountId,
  type AddEntryTemplateInput,
  type DomainError,
  type EntryTemplateId,
  type Err,
  type Money,
  type Result,
  type Side,
} from '@repo/contracts';
import { type AccountNames } from '../../accounts/domain/account';
import {
  MEMO_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  balanceOf,
  notInChart,
  textLength,
} from '../../entries/domain/entry';
import { moneyToMinorUnits } from '../../money/domain/money';

export const ENTRY_TEMPLATE_LIMIT = 50;

export type EntryTemplateLine = {
  readonly account: AccountId | null;
  readonly side: Side;
  readonly amount: Money | null;
};

export type EntryTemplate = {
  readonly id: EntryTemplateId;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly EntryTemplateLine[];
};

const invalid = (message: string): Err<DomainError> => err(domainError('INVALID_INPUT', message));

export const sameTitle = (first: string, second: string): boolean =>
  first.trim().toLowerCase() === second.trim().toLowerCase();

function checkLines(
  drafts: AddEntryTemplateInput['lines'],
  names: AccountNames,
): Result<readonly EntryTemplateLine[], DomainError> {
  const lines: EntryTemplateLine[] = [];
  for (const draft of drafts) {
    const account = names.get(draft.account);
    if (account === undefined) {
      return notInChart(draft.account);
    }
    if (draft.amount !== null && moneyToMinorUnits(draft.amount) <= 0) {
      return invalid('An amount, when given, must be greater than zero.');
    }
    lines.push({ account: account.id, side: draft.side, amount: draft.amount });
  }
  return ok(lines);
}

function checkBalanced(lines: readonly EntryTemplateLine[]): Result<void, DomainError> {
  const given = lines.flatMap((line) => (line.amount === null ? [] : [{ side: line.side, amount: line.amount }]));
  if (given.length < lines.length) {
    return ok(undefined);
  }
  const balance = balanceOf(given);
  if (!balance.ok) {
    return balance;
  }
  return balance.value.balanced
    ? ok(undefined)
    : err(domainError('UNBALANCED', 'The debits and the credits differ.'));
}

export function makeEntryTemplate(
  draft: AddEntryTemplateInput,
  id: EntryTemplateId,
  names: AccountNames,
): Result<EntryTemplate, DomainError> {
  const title = draft.title.trim();
  if (title === '') {
    return invalid('A frequent entry needs a Title.');
  }
  if (textLength(title) > TITLE_MAX_LENGTH) {
    return err(
      domainError(
        'TITLE_TOO_LONG',
        `A Title can be at most ${String(TITLE_MAX_LENGTH)} characters once trimmed.`,
      ),
    );
  }

  const memo = draft.memo.trim();
  if (textLength(memo) > MEMO_MAX_LENGTH) {
    return err(
      domainError(
        'MEMO_TOO_LONG',
        `A memo can be at most ${String(MEMO_MAX_LENGTH)} characters once trimmed.`,
      ),
    );
  }

  const hasBothSides =
    draft.lines.some((line) => line.side === 'debit') && draft.lines.some((line) => line.side === 'credit');
  if (!hasBothSides) {
    return invalid('A frequent entry needs at least one debit and one credit.');
  }

  const lines = checkLines(draft.lines, names);
  if (!lines.ok) {
    return lines;
  }

  const balanced = checkBalanced(lines.value);
  if (!balanced.ok) {
    return balanced;
  }

  return ok({ id, title, memo, lines: lines.value });
}
