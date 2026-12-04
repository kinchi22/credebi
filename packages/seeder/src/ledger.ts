import { err, ok, type DomainError, type Money, type Result, type Side } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import { daysAfter, makePostedEntry, type Entry } from '@repo/core/entries';
import { MONEY_ZERO, addMoney, money, negateMoney, sumMoney } from '@repo/core/money';
import { type LogicalIds } from './logical-ids';
import { type Random } from './random';

export type PostedLine = {
  readonly account: Account;
  readonly side: Side;
  readonly amount: Money;
};

export type Posting = {
  readonly date: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly PostedLine[];
};

export type Ledger = {
  readonly post: (posting: Posting) => void;
  readonly balance: (account: Account) => Money;
  readonly of: (minorUnits: number) => Money;
  readonly add: (left: Money, right: Money) => Money;
  readonly subtract: (left: Money, right: Money) => Money;
  readonly sum: (amounts: readonly Money[]) => Money;
  readonly finish: () => Result<readonly Entry[], DomainError>;
};

export type LedgerSetup = {
  readonly accounts: readonly Account[];
  readonly referenceDate: string;
  readonly random: Random;
  readonly ids: LogicalIds;
};

const FIRST_HOUR_UTC = 9;
const LAST_HOUR_UTC = 14;
const SCHEDULED_AHEAD_DAYS = 14;

export function createLedger({ accounts, referenceDate, random, ids }: LedgerSetup): Ledger {
  const entries: Entry[] = [];
  const balances = new Map<string, Money>();
  let failure: DomainError | undefined;

  const tracked = (result: Result<Money, DomainError>): Money => {
    if (result.ok) {
      return result.value;
    }
    failure ??= result.error;
    return MONEY_ZERO;
  };

  const add = (left: Money, right: Money): Money => tracked(addMoney(left, right));
  const subtract = (left: Money, right: Money): Money => add(left, negateMoney(right));

  const enteredAt = (date: string): Date => {
    const day =
      date <= referenceDate ? date : daysAfter(referenceDate, -random.int(1, SCHEDULED_AHEAD_DAYS));
    const hour = String(random.int(FIRST_HOUR_UTC, LAST_HOUR_UTC)).padStart(2, '0');
    const minute = String(random.int(0, 59)).padStart(2, '0');
    return new Date(`${day}T${hour}:${minute}:00.000Z`);
  };

  const post = (posting: Posting): void => {
    if (failure !== undefined) {
      return;
    }
    const stamped = enteredAt(posting.date);
    const entry = makePostedEntry(
      {
        entryDate: posting.date,
        title: posting.title,
        memo: posting.memo,
        lines: posting.lines.map((line) => ({
          account: line.account.id,
          side: line.side,
          amount: line.amount,
        })),
      },
      { id: ids.newEntryId(), createdAt: stamped, enteredAt: stamped },
      accounts,
    );
    if (!entry.ok) {
      failure = entry.error;
      return;
    }
    entries.push(entry.value);
    for (const line of posting.lines) {
      const held = balances.get(line.account.id) ?? MONEY_ZERO;
      balances.set(
        line.account.id,
        line.side === 'debit' ? add(held, line.amount) : subtract(held, line.amount),
      );
    }
  };

  return {
    post,
    balance: (account) => balances.get(account.id) ?? MONEY_ZERO,
    of: (minorUnits) => tracked(money(minorUnits)),
    add,
    subtract,
    sum: (amounts) => tracked(sumMoney(amounts)),
    finish: () =>
      failure === undefined
        ? ok(entries.toSorted((first, second) => first.entryDate.localeCompare(second.entryDate)))
        : err(failure),
  };
}
