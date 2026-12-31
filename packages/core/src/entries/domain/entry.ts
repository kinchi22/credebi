import {
  domainError,
  err,
  ok,
  type AccountId,
  type DomainError,
  type EntryId,
  type Err,
  type Money,
  type Result,
  type Side,
} from '@repo/contracts';
import { accountNames, type Account, type AccountNames } from '../../accounts/domain/account';
import { checkActiveOn } from '../../accounts/domain/active-period';
import { moneyToMinorUnits, sumMoney } from '../../money/domain/money';

export const MEMO_MAX_LENGTH = 200;

export const TITLE_MAX_LENGTH = 40;

export function textLength(text: string): number {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- ADR-0010 and ADR-0027 count a memo and a Title in code points, which is what spreading yields
  return [...text].length;
}

export type EntryLine = {
  readonly account: AccountId;
  readonly accountName: string;
  readonly side: Side;
  readonly amount: Money;
};

export type Entry = {
  readonly id: EntryId;
  readonly entryDate: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly EntryLine[];
  readonly total: Money;
  readonly createdAt: Date;
  readonly enteredAt: Date;
};

export type EntryDraft = {
  readonly entryDate: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly {
    readonly account: string;
    readonly side: Side;
    readonly amount: Money;
  }[];
};

export type FoundEntry = {
  readonly entry: Entry;
  readonly reversed: boolean;
};

export type EntryStamp = {
  readonly id: EntryId;
  readonly createdAt: Date;
  readonly enteredAt: Date;
};

const invalid = (message: string): Err<DomainError> =>
  err(domainError('INVALID_INPUT', message));

export const notInChart = (account: string): Err<DomainError> =>
  invalid(`Account "${account}" is not in the User's chart of accounts.`);

export const entryNotFound = (id: EntryId): Err<DomainError> =>
  err(domainError('NOT_FOUND', `No entry ${id} is visible to this User.`));

export function checkedTitle(typed: string): Result<string, DomainError> {
  const title = typed.trim();
  return textLength(title) > TITLE_MAX_LENGTH
    ? err(
        domainError(
          'TITLE_TOO_LONG',
          `A Title can be at most ${String(TITLE_MAX_LENGTH)} characters once trimmed.`,
        ),
      )
    : ok(title);
}

export function checkedMemo(typed: string): Result<string, DomainError> {
  const memo = typed.trim();
  return textLength(memo) > MEMO_MAX_LENGTH
    ? err(
        domainError(
          'MEMO_TOO_LONG',
          `A memo can be at most ${String(MEMO_MAX_LENGTH)} characters once trimmed.`,
        ),
      )
    : ok(memo);
}

export function checkedTitleAndMemo(draft: {
  readonly title: string;
  readonly memo: string;
}): Result<{ readonly title: string; readonly memo: string }, DomainError> {
  const title = checkedTitle(draft.title);
  if (!title.ok) {
    return title;
  }
  const memo = checkedMemo(draft.memo);
  return memo.ok ? ok({ title: title.value, memo: memo.value }) : memo;
}

export function requireBothSides(
  lines: readonly { readonly side: Side }[],
): Result<void, DomainError> {
  return hasBothSides(lines)
    ? ok(undefined)
    : invalid('An entry needs at least one debit and one credit.');
}

export function makeEntry(
  draft: EntryDraft,
  stamp: EntryStamp,
  names: AccountNames,
): Result<Entry, DomainError> {
  const described = checkedTitleAndMemo(draft);
  if (!described.ok) {
    return described;
  }
  const { title, memo } = described.value;

  const lines = checkLines(draft.lines, names);
  if (!lines.ok) {
    return lines;
  }

  const total = balancedTotal(lines.value);
  if (!total.ok) {
    return total;
  }

  return ok({
    id: stamp.id,
    entryDate: draft.entryDate,
    title,
    memo,
    lines: lines.value,
    total: total.value,
    createdAt: stamp.createdAt,
    enteredAt: stamp.enteredAt,
  });
}

export function makePostedEntry(
  draft: EntryDraft,
  stamp: EntryStamp,
  accounts: readonly Account[],
): Result<Entry, DomainError> {
  const entry = makeEntry(draft, stamp, accountNames(accounts));
  if (!entry.ok) {
    return entry;
  }
  const active = checkActiveOn(
    accounts,
    entry.value.entryDate,
    entry.value.lines.map((line) => line.account),
  );
  return active.ok ? entry : active;
}

function checkLines(
  drafts: EntryDraft['lines'],
  names: AccountNames,
): Result<readonly EntryLine[], DomainError> {
  if (drafts.length < 2) {
    return invalid('An entry needs two or more lines.');
  }

  const lines: EntryLine[] = [];
  for (const line of drafts) {
    const account = names.get(line.account);
    if (account === undefined) {
      return notInChart(line.account);
    }
    if (moneyToMinorUnits(line.amount) <= 0) {
      return invalid('Every line needs an amount greater than zero.');
    }
    lines.push({
      account: account.id,
      accountName: account.name,
      side: line.side,
      amount: line.amount,
    });
  }
  return ok(lines);
}

export type Balance = {
  readonly debits: Money;
  readonly credits: Money;
  readonly bothSides: boolean;
  readonly balanced: boolean;
};

export const hasBothSides = (lines: readonly { readonly side: Side }[]): boolean =>
  lines.some((line) => line.side === 'debit') && lines.some((line) => line.side === 'credit');

export function balanceOf(
  lines: readonly { readonly side: Side; readonly amount: Money }[],
): Result<Balance, DomainError> {
  const debits = lines.filter((line) => line.side === 'debit').map((line) => line.amount);
  const credits = lines.filter((line) => line.side === 'credit').map((line) => line.amount);
  const debitTotal = sumMoney(debits);
  if (!debitTotal.ok) {
    return invalid('The debits add up to more than an amount can hold.');
  }
  const creditTotal = sumMoney(credits);
  if (!creditTotal.ok) {
    return invalid('The credits add up to more than an amount can hold.');
  }
  const bothSides = hasBothSides(lines);
  return ok({
    debits: debitTotal.value,
    credits: creditTotal.value,
    bothSides,
    balanced: bothSides && debitTotal.value === creditTotal.value,
  });
}

function balancedTotal(lines: readonly EntryLine[]): Result<Money, DomainError> {
  const sides = requireBothSides(lines);
  if (!sides.ok) {
    return sides;
  }
  const balance = balanceOf(lines);
  if (!balance.ok) {
    return balance;
  }
  if (!balance.value.balanced) {
    return err(domainError('UNBALANCED', 'The debits and the credits differ.'));
  }
  return ok(balance.value.debits);
}
