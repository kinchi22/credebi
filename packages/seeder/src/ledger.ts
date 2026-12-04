import { err, ok, type DomainError, type Money, type Result, type Side } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import {
  checkReversible,
  daysAfter,
  makeCorrection,
  makePostedEntry,
  makeReversal,
  type Entry,
  type Reversal,
} from '@repo/core/entries';
import { MONEY_ZERO, addMoney, money, negateMoney, roundUpToMultiple, scaleMoney, sumMoney } from '@repo/core/money';
import { type EntryCorrection } from './books';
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
  readonly enteredAt?: Date;
};

export type Wording = {
  readonly title: string;
  readonly memo: string;
};

export type Ledger = {
  readonly post: (posting: Posting) => Entry | undefined;
  readonly move: (
    date: string,
    wording: Wording,
    debit: Account,
    credit: Account,
    amount: Money,
  ) => Entry | undefined;
  readonly reverse: (entry: Entry, at: Date) => Reversal | undefined;
  readonly correct: (entry: Entry, posting: Posting, at: Date) => Entry | undefined;
  readonly posted: () => readonly Entry[];
  readonly corrections: () => readonly EntryCorrection[];
  readonly balance: (account: Account) => Money;
  readonly of: (minorUnits: number) => Money;
  readonly scale: (amount: Money, numerator: number, denominator: number) => Money;
  readonly roundUp: (amount: Money, multiple: Money) => Money;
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
  const corrected: EntryCorrection[] = [];
  const timeOn = (day: string): Date => {
    const hour = String(random.int(FIRST_HOUR_UTC, LAST_HOUR_UTC)).padStart(2, '0');
    const minute = String(random.int(0, 59)).padStart(2, '0');
    return new Date(`${day}T${hour}:${minute}:00.000Z`);
  };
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

  const enteredAt = (date: string): Date =>
    timeOn(date <= referenceDate ? date : daysAfter(referenceDate, -random.int(1, SCHEDULED_AHEAD_DAYS)));

  const record = (entry: Entry): void => {
    entries.push(entry);
    for (const line of entry.lines) {
      const held = balances.get(line.account) ?? MONEY_ZERO;
      balances.set(
        line.account,
        line.side === 'debit' ? add(held, line.amount) : subtract(held, line.amount),
      );
    }
  };

  const drafted = (posting: Posting) => ({
    entryDate: posting.date,
    title: posting.title,
    memo: posting.memo,
    lines: posting.lines.map((line) => ({
      account: line.account.id,
      side: line.side,
      amount: line.amount,
    })),
  });

  const post = (posting: Posting): Entry | undefined => {
    if (failure !== undefined) {
      return undefined;
    }
    const stamped = posting.enteredAt ?? enteredAt(posting.date);
    const entry = makePostedEntry(
      drafted(posting),
      { id: ids.newEntryId(), createdAt: stamped, enteredAt: stamped },
      accounts,
    );
    if (!entry.ok) {
      failure = entry.error;
      return undefined;
    }
    record(entry.value);
    return entry.value;
  };

  const move = (
    date: string,
    wording: Wording,
    debit: Account,
    credit: Account,
    value: Money,
  ): Entry | undefined =>
    post({
      date,
      ...wording,
      lines: [
        { account: debit, side: 'debit', amount: value },
        { account: credit, side: 'credit', amount: value },
      ],
    });

  const reversedIds = new Set<string>();

  const reverse = (entry: Entry, at: Date): Reversal | undefined => {
    if (failure !== undefined) {
      return undefined;
    }
    const reversible = checkReversible(entry, reversedIds.has(entry.id));
    if (!reversible.ok) {
      failure = reversible.error;
      return undefined;
    }
    const reversal = makeReversal(entry, { id: ids.newEntryId(), createdAt: at, enteredAt: at });
    reversedIds.add(entry.id);
    record(reversal);
    return reversal;
  };

  const correct = (entry: Entry, posting: Posting, at: Date): Entry | undefined => {
    if (failure !== undefined) {
      return undefined;
    }
    const reversible = checkReversible(entry, reversedIds.has(entry.id));
    if (!reversible.ok) {
      failure = reversible.error;
      return undefined;
    }
    const correction = makeCorrection(
      entry,
      drafted(posting),
      { replacement: ids.newEntryId(), reversal: ids.newEntryId() },
      at,
      accounts,
    );
    if (!correction.ok) {
      failure = correction.error;
      return undefined;
    }
    reversedIds.add(entry.id);
    record(correction.value.reversal);
    record(correction.value.replacement);
    corrected.push({ reversal: correction.value.reversal.id, replacement: correction.value.replacement.id });
    return correction.value.replacement;
  };

  return {
    post,
    move,
    reverse,
    correct,
    posted: () => entries,
    corrections: () => corrected,
    balance: (account) => balances.get(account.id) ?? MONEY_ZERO,
    of: (minorUnits) => tracked(money(minorUnits)),
    scale: (amount, numerator, denominator) => tracked(scaleMoney(amount, numerator, denominator)),
    roundUp: (amount, multiple) => tracked(roundUpToMultiple(amount, multiple)),
    add,
    subtract,
    sum: (amounts) => tracked(sumMoney(amounts)),
    finish: () =>
      failure === undefined
        ? ok(entries.toSorted((first, second) => first.entryDate.localeCompare(second.entryDate)))
        : err(failure),
  };
}
