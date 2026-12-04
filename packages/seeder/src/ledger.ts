import { err, ok, type DomainError, type Result, type Side } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import { daysAfter, makePostedEntry, type Entry } from '@repo/core/entries';
import { money } from '@repo/core/money';
import { type LogicalIds } from './logical-ids';
import { type Random } from './random';

export type PostedLine = {
  readonly account: Account;
  readonly side: Side;
  readonly amount: number;
};

export type Posting = {
  readonly date: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly PostedLine[];
};

export type Ledger = {
  readonly post: (posting: Posting) => void;
  readonly balance: (account: Account) => number;
  readonly finish: () => Result<readonly Entry[], DomainError>;
};

export type LedgerSetup = {
  readonly accounts: readonly Account[];
  readonly referenceDate: string;
  readonly random: Random;
  readonly ids: LogicalIds;
};

const FIRST_HOUR = 7;
const LAST_HOUR = 22;
const SCHEDULED_AHEAD_DAYS = 14;

export function createLedger({ accounts, referenceDate, random, ids }: LedgerSetup): Ledger {
  const entries: Entry[] = [];
  const balances = new Map<string, number>();
  let failure: DomainError | undefined;

  const enteredAt = (date: string): Date => {
    const day = date <= referenceDate ? date : daysAfter(referenceDate, -random.int(1, SCHEDULED_AHEAD_DAYS));
    const hour = String(random.int(FIRST_HOUR, LAST_HOUR)).padStart(2, '0');
    const minute = String(random.int(0, 59)).padStart(2, '0');
    return new Date(`${day}T${hour}:${minute}:00.000Z`);
  };

  const post = (posting: Posting): void => {
    if (failure !== undefined) {
      return;
    }
    const lines = posting.lines.map((line) => ({ ...line, money: money(line.amount) }));
    const unusable = lines.find((line) => !line.money.ok);
    if (unusable?.money.ok === false) {
      failure = unusable.money.error;
      return;
    }
    const stamped = enteredAt(posting.date);
    const entry = makePostedEntry(
      {
        entryDate: posting.date,
        title: posting.title,
        memo: posting.memo,
        lines: lines.flatMap((line) =>
          line.money.ok ? [{ account: line.account.id, side: line.side, amount: line.money.value }] : [],
        ),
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
      const signed = line.side === 'debit' ? line.amount : -line.amount;
      balances.set(line.account.id, (balances.get(line.account.id) ?? 0) + signed);
    }
  };

  return {
    post,
    balance: (account) => balances.get(account.id) ?? 0,
    finish: () =>
      failure === undefined
        ? ok(entries.toSorted((first, second) => first.entryDate.localeCompare(second.entryDate)))
        : err(failure),
  };
}
