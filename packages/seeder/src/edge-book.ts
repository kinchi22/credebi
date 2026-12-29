import {
  domainError,
  err,
  ok,
  type AccountType,
  type DomainError,
  type Language,
  type Money,
  type RepeatRule,
  type Result,
  type Side,
} from '@repo/contracts';
import {
  addedAccount,
  addedGroup,
  startingNodes,
  type Account,
  type AccountGroup,
  type Chart,
} from '@repo/core/accounts';
import { type Entry, type Reversal } from '@repo/core/entries';
import { type EntryTemplate } from '@repo/core/entry-templates';
import { type EntryCorrection, type LogicalBooks } from './books';
import { monthBudgets, type MonthBudgets } from './budgets';
import { createLedger, type Ledger, type Posting } from './ledger';
import { createLogicalIds } from './logical-ids';
import { createRandom } from './random';
import { templatesOf } from './templates';
import { startingChartCopy } from './starting-copy';

export class BuildFailure extends Error {
  readonly failure: DomainError;

  constructor(failure: DomainError) {
    super(failure.message);
    this.failure = failure;
  }
}

export type Placement = {
  readonly group?: AccountGroup;
  readonly from?: string;
  readonly until?: string;
  readonly description?: string;
  readonly fixed?: boolean;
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
  readonly lines: readonly Line[];
};

export type TemplateLine = {
  readonly account: Account;
  readonly side: Side;
  readonly amount: number | null;
};

export type TakenTemplate = {
  readonly title: string;
  readonly memo: string;
  readonly repeat: RepeatRule | null;
  readonly lines: readonly {
    readonly account: Account | null;
    readonly side: Side;
    readonly amount: Money | null;
  }[];
};

export type BudgetLine = {
  readonly account: Account;
  readonly amount: number;
};

export type TakenBudget = {
  readonly month: string;
  readonly lines: readonly { readonly account: Account; readonly amount: Money }[];
};

export type Taken = {
  readonly accounts: readonly Account[];
  readonly groups: readonly AccountGroup[];
  readonly entries: readonly Entry[];
  readonly templates: readonly TakenTemplate[];
  readonly budgets: readonly TakenBudget[];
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
  readonly template: (title: string, memo: string, lines: readonly TemplateLine[], repeat?: RepeatRule) => void;
  readonly remove: (account: Account) => void;
  readonly budget: (month: string, lines: readonly BudgetLine[]) => void;
  readonly end: (account: Account, until: string) => void;
  readonly reverse: (entry: Entry, at: Date) => Reversal;
  readonly correct: (entry: Entry, change: Change, at: Date) => Entry;
  readonly corrections: () => readonly EntryCorrection[];
  readonly take: () => Taken;
  readonly finish: () => LogicalBooks;
};

export const debit = (account: Account, amount: number): Line => ({ account, side: 'debit', amount });

export const credit = (account: Account, amount: number): Line => ({ account, side: 'credit', amount });

export const instant = (day: string, time = '09:00'): Date => new Date(`${day}T${time}:00.000Z`);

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
  let templates: readonly EntryTemplate[] = [];
  const budgets: MonthBudgets[] = [];
  const marks = { accounts: accounts.length, groups: groups.length, entries: 0, templates: 0, budgets: 0 };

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

  const posted = <Made extends Entry>(entry: Made | undefined): Made => {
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
            fixed: placement.fixed ?? false,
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
    template: (title, memo, lines, repeat) => {
      const made = unwrapped(
        templatesOf(
          [
            {
              title,
              memo,
              ...(repeat === undefined ? {} : { repeat }),
              lines: lines.map((line) => ({
                account: line.account,
                side: line.side,
                amount: line.amount === null ? null : ledger.of(line.amount),
              })),
            },
          ],
          accounts,
          ids,
        ),
      );
      templates = [...templates, ...made];
    },
    remove: (removed) => {
      if (ledger.posted().some((posted) => posted.lines.some((line) => line.account === removed.id))) {
        throw new BuildFailure(domainError('CONFLICT', `The Account "${removed.name}" holds Entries, so it cannot be removed.`));
      }
      accounts.splice(accounts.indexOf(removed), 1);
      templates = templates.map((template) => ({
        ...template,
        lines: template.lines.map((line) => (line.account === removed.id ? { ...line, account: null } : line)),
      }));
    },
    budget: (month, lines) => {
      budgets.push(
        unwrapped(
          monthBudgets(
            chart(),
            month,
            lines.map(({ account, amount }) => ({ account: account.id, amount: ledger.of(amount) })),
          ),
        ),
      );
    },
    end: (ended, until) => {
      if (
        ledger
          .posted()
          .some((posted) => posted.entryDate > until && posted.lines.some((line) => line.account === ended.id))
      ) {
        throw new BuildFailure(domainError('CONFLICT', `The Account "${ended.name}" holds Entries after ${until}.`));
      }
      accounts.splice(accounts.indexOf(ended), 1, { ...ended, activeUntil: until });
    },
    reverse: (reversed, at) => posted(ledger.reverse(reversed, at)),
    correct: (corrected, { date, lines }, at) =>
      posted(
        ledger.correct(
          corrected,
          posting(date ?? corrected.entryDate, corrected.title, lines, { memo: corrected.memo }),
          at,
        ),
      ),
    corrections: ledger.corrections,
    take: () => {
      const taken = {
        accounts: accounts.slice(marks.accounts),
        groups: groups.slice(marks.groups),
        entries: ledger.posted().slice(marks.entries),
        templates: templates.slice(marks.templates).map(({ title, memo, repeat, lines }) => ({
          title,
          memo,
          repeat,
          lines: lines.map(({ account, side, amount }) => ({
            account: accounts.find(({ id }) => id === account) ?? null,
            side,
            amount,
          })),
        })),
        budgets: budgets.slice(marks.budgets).map(({ month, amounts }) => ({
          month,
          lines: amounts.flatMap(({ account, amount }) => {
            const named = accounts.find(({ id }) => id === account);
            return named === undefined ? [] : [{ account: named, amount }];
          }),
        })),
      };
      marks.accounts = accounts.length;
      marks.groups = groups.length;
      marks.entries = ledger.posted().length;
      marks.templates = templates.length;
      marks.budgets = budgets.length;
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
        templates,
        budgets: [...new Set(budgets.map(({ month }) => month))].toSorted().map((month) => ({
          month,
          amounts: budgets.filter((each) => each.month === month).flatMap(({ amounts }) => amounts),
        })),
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
