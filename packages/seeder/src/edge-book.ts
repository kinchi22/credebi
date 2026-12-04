import {
  domainError,
  err,
  ok,
  type AccountType,
  type DomainError,
  type Language,
  type Result,
} from '@repo/contracts';
import {
  addedAccount,
  addedGroup,
  startingNodes,
  type Account,
  type AccountGroup,
  type Chart,
} from '@repo/core/accounts';
import { type Entry } from '@repo/core/entries';
import { type LogicalBooks } from './books';
import { createLedger, type Ledger, type Posting } from './ledger';
import { createLogicalIds } from './logical-ids';
import { createRandom } from './random';
import { startingChartCopy } from './starting-copy';

export class BuildFailure extends Error {
  constructor(readonly failure: DomainError) {
    super(failure.message);
  }
}

export type Placement = {
  readonly group?: AccountGroup;
  readonly from?: string;
  readonly until?: string;
  readonly description?: string;
};

export type Line = {
  readonly account: Account;
  readonly side: 'debit' | 'credit';
  readonly amount: number;
};

export type Extras = {
  readonly memo?: string;
  readonly enteredAt?: Date;
};

export type Change = {
  readonly date?: string;
  readonly amount: number;
};

export type Taken = {
  readonly accounts: readonly Account[];
  readonly groups: readonly AccountGroup[];
  readonly entries: readonly Entry[];
};

export type Book = {
  readonly startsOn: string;
  readonly equity: Account;
  readonly group: (accountType: AccountType, name: string) => AccountGroup;
  readonly account: (accountType: AccountType, name: string, placement?: Placement) => Account;
  readonly entry: (date: string, title: string, lines: readonly Line[], extras?: Extras) => Entry;
  readonly move: (
    date: string,
    title: string,
    debit: Account,
    credit: Account,
    amount: number,
    extras?: Extras,
  ) => Entry;
  readonly reverse: (entry: Entry, at: Date) => void;
  readonly correct: (entry: Entry, change: Change, at: Date) => Entry;
  readonly take: () => Taken;
  readonly finish: () => LogicalBooks;
};

export const debit = (account: Account, amount: number): Line => ({ account, side: 'debit', amount });

export const credit = (account: Account, amount: number): Line => ({ account, side: 'credit', amount });

export const instant = (day: string, time = '09:00'): Date => new Date(`${day}T${time}:00.000Z`);

const absent = (account: string): never => {
  throw new BuildFailure(domainError('INVALID_INPUT', `The book holds no Account ${account}.`));
};

const unwrapped = <Value>(result: Result<Value, DomainError>): Value => {
  if (!result.ok) {
    throw new BuildFailure(result.error);
  }
  return result.value;
};

export type BookSetup = {
  readonly seed: number;
  readonly startsOn: string;
  readonly referenceDate: string;
  readonly language: Language;
};

export function createBook({ seed, startsOn, referenceDate, language }: BookSetup): Book {
  const ids = createLogicalIds();
  const nodes = startingNodes(startsOn, startingChartCopy(language), ids);
  const starting = nodes.chart;
  const accounts: Account[] = [...starting.accounts];
  let groups: readonly AccountGroup[] = starting.groups;
  const ledger: Ledger = createLedger({
    accounts,
    referenceDate,
    random: createRandom(seed),
    ids,
  });
  const chart = (): Chart => ({ accounts, groups });
  const marks = { accounts: accounts.length, groups: groups.length, entries: 0 };

  const posting = (date: string, title: string, lines: readonly Line[], extras: Extras): Posting => ({
    date,
    title,
    memo: extras.memo ?? '',
    lines: lines.map((line) => ({
      account: line.account,
      side: line.side,
      amount: ledger.of(line.amount),
    })),
    ...(extras.enteredAt === undefined ? {} : { enteredAt: extras.enteredAt }),
  });

  const posted = (entry: Entry | undefined): Entry => {
    if (entry === undefined) {
      unwrapped(ledger.finish());
      throw new BuildFailure(domainError('INVALID_INPUT', 'The Entry was not posted.'));
    }
    return entry;
  };

  const entry: Book['entry'] = (date, title, lines, extras = {}) =>
    posted(ledger.post(posting(date, title, lines, extras)));

  return {
    startsOn,
    equity: nodes.accounts.openingBalanceEquity,
    group: (accountType, name) => {
      const made = unwrapped(
        addedGroup(chart(), accountType, { name, description: '' }, ids.newAccountGroupId()),
      );
      groups = [...groups, made];
      return made;
    },
    account: (accountType, name, placement = {}) => {
      const made = unwrapped(
        addedAccount(
          chart(),
          accountType,
          {
            name,
            description: placement.description ?? '',
            groupId: placement.group?.id ?? null,
            activeFrom: placement.from ?? startsOn,
            activeUntil: placement.until ?? null,
          },
          ids.newAccountId(),
        ),
      );
      accounts.push(made);
      return made;
    },
    entry,
    move: (date, title, from, to, amount, extras = {}) =>
      entry(date, title, [debit(from, amount), credit(to, amount)], extras),
    reverse: (reversed, at) => {
      posted(ledger.reverse(reversed, at));
    },
    correct: (corrected, { date, amount }, at) =>
      posted(
        ledger.correct(
          corrected,
          posting(
            date ?? corrected.entryDate,
            corrected.title,
            corrected.lines.map((line) => ({
              account: accounts.find(({ id }) => id === line.account) ?? absent(line.account),
              side: line.side,
              amount,
            })),
            { memo: corrected.memo },
          ),
          at,
        ),
      ),
    take: () => {
      const taken = {
        accounts: accounts.slice(marks.accounts),
        groups: groups.slice(marks.groups),
        entries: ledger.posted().slice(marks.entries),
      };
      marks.accounts = accounts.length;
      marks.groups = groups.length;
      marks.entries = ledger.posted().length;
      return taken;
    },
    finish: () => {
      const entries = unwrapped(ledger.finish());
      return {
        startsOn,
        starting,
        added: {
          groups: groups.filter(({ id }) => !starting.groups.some((group) => group.id === id)),
          accounts: accounts.filter(({ id }) => !starting.accounts.some((each) => each.id === id)),
        },
        entries,
      };
    },
  };
}

export const resultOf = <Value>(build: () => Value): Result<Value, DomainError> => {
  try {
    return ok(build());
  } catch (error) {
    if (error instanceof BuildFailure) {
      return err(error.failure);
    }
    throw error;
  }
};
