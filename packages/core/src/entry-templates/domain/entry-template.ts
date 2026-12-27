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
  type RepeatRule,
  type Result,
  type Side,
} from '@repo/contracts';
import { type AccountNames } from '../../accounts/domain/account';
import {
  balanceOf,
  checkedTitleAndMemo,
  notInChart,
  requireBothSides,
} from '../../entries/domain/entry';
import { monthEndDiffers } from './occurrence';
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
  readonly repeat: RepeatRule | null;
};

export type ListedEntryTemplate = EntryTemplate & {
  readonly latestEntryDay: string | null;
};

const invalid = (message: string): Err<DomainError> => err(domainError('INVALID_INPUT', message));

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
      return err(
        domainError('INVALID_AMOUNT', 'An amount, when given, must be a whole number greater than zero.'),
      );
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

const keptRepeat = (repeat: RepeatRule | null): RepeatRule | null =>
  repeat === null
    ? null
    : { ...repeat, monthEnd: repeat.monthEnd && monthEndDiffers(repeat.every, repeat.firstDay) };

export function makeEntryTemplate(
  draft: AddEntryTemplateInput,
  id: EntryTemplateId,
  names: AccountNames,
): Result<EntryTemplate, DomainError> {
  const described = checkedTitleAndMemo(draft);
  if (!described.ok) {
    return described;
  }
  const { title, memo } = described.value;
  if (title === '') {
    return invalid('A frequent entry needs a Title.');
  }

  const sides = requireBothSides(draft.lines);
  if (!sides.ok) {
    return sides;
  }

  const lines = checkLines(draft.lines, names);
  if (!lines.ok) {
    return lines;
  }

  const balanced = checkBalanced(lines.value);
  if (!balanced.ok) {
    return balanced;
  }

  return ok({ id, title, memo, lines: lines.value, repeat: keptRepeat(draft.repeat) });
}
