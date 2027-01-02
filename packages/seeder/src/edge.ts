import { type DomainError, type Result } from '@repo/contracts';
import { calendarMonth, daysAfter, isReversal, monthsAfter, type Entry } from '@repo/core/entries';
import { moneyToMinorUnits } from '@repo/core/money';
import { type EntryCorrection, type LogicalBooks } from './books';
import { ACCOUNT_TREND_CARRIED_BALANCE, ACCOUNT_TREND_NEGATIVE_DAY } from './edge-cases-account-trend';
import {
  ACTIVE_PERIOD_BOUNDARIES,
  EMPTY_GROUPS_AND_UNGROUPED,
  FIXED_AND_VARIABLE,
  LARGE_AMOUNTS,
  SCALE_BREAK,
  SHARES_BEYOND_RANGE,
  SPARSE_TIME_SERIES,
  ZERO_AND_NEGATIVE_BALANCES,
  ZERO_DENOMINATOR,
} from './edge-cases-accounts';
import {
  ACCOUNT_ENDED_WHILE_BUDGETED,
  BUDGET_PASSED,
  MONTH_PLANNED_AT_A_LOSS,
  NEGATIVE_ACTUAL,
  UNBUDGETED_MONTHS,
  ZERO_BUDGET_WITH_SPENDING,
} from './edge-cases-budgets';
import {
  BACKDATE_SPAN_DAYS,
  FUTURE_AND_BACKDATED,
  LEAP_DAY,
  MONTH_BOUNDARY,
  NON_LEAP_FEBRUARY,
  YEAR_BOUNDARY,
} from './edge-cases-calendar';
import {
  CORRECTED_ENTRY_ORDERING,
  CORRECTIONS,
  DELETIONS_BY_REVERSAL,
  DUPLICATE_TITLES_AND_DAYS,
  MULTI_LINE_ENTRIES,
  ORDERING,
} from './edge-cases-entries';
import {
  RECURRING_ENTERED_AHEAD,
  RECURRING_ENTERED_BY_HAND,
  RECURRING_LEAP_YEARLY,
  RECURRING_MISSED_MONTH,
  RECURRING_MONTH_END,
  RECURRING_WEEKEND_HELD,
} from './edge-cases-recurring';
import {
  BLANK_AMOUNT_TEMPLATE,
  ENDED_ACCOUNT_TEMPLATE,
  ENTRY_TEMPLATE_LIMIT_CASE,
  REMOVED_ACCOUNT_TEMPLATE,
  SEVERAL_LINES_TEMPLATE,
} from './edge-cases-templates';
import { LONG_TEXT, MULTILINGUAL_TEXT } from './edge-cases-text';
import { INCOME_STATEMENT_TREND } from './edge-cases-trend';
import { createBook, resultOf, type Book, type Taken, type TakenTemplate } from './edge-book';
import { describeTemplate, EDGE_PARTS, type Case, type ExpectedTemplate, type EdgePart, type Expectation } from './edge-catalog';
import { type OwnCase, type OwnScope, type SharedCase } from './edge-spec';
import { seedSubject, type RunParameters } from './scenario';
import { VOCABULARY } from './vocabulary';

export const SHARED_CASES: readonly SharedCase[] = [
  LEAP_DAY,
  NON_LEAP_FEBRUARY,
  MONTH_BOUNDARY,
  YEAR_BOUNDARY,
  MULTI_LINE_ENTRIES,
  CORRECTIONS,
  DELETIONS_BY_REVERSAL,
  ACTIVE_PERIOD_BOUNDARIES,
  EMPTY_GROUPS_AND_UNGROUPED,
  ZERO_AND_NEGATIVE_BALANCES,
  ZERO_DENOMINATOR,
  SHARES_BEYOND_RANGE,
  DUPLICATE_TITLES_AND_DAYS,
  ORDERING,
  CORRECTED_ENTRY_ORDERING,
  LONG_TEXT,
  MULTILINGUAL_TEXT,
  BLANK_AMOUNT_TEMPLATE,
  ENDED_ACCOUNT_TEMPLATE,
  REMOVED_ACCOUNT_TEMPLATE,
  SEVERAL_LINES_TEMPLATE,
  BUDGET_PASSED,
  ZERO_BUDGET_WITH_SPENDING,
  NEGATIVE_ACTUAL,
  ACCOUNT_ENDED_WHILE_BUDGETED,
  MONTH_PLANNED_AT_A_LOSS,
  FIXED_AND_VARIABLE,
  UNBUDGETED_MONTHS,
  ACCOUNT_TREND_CARRIED_BALANCE,
  ACCOUNT_TREND_NEGATIVE_DAY,
];

export const OWN_CASES: readonly OwnCase[] = [
  FUTURE_AND_BACKDATED,
  LARGE_AMOUNTS,
  SPARSE_TIME_SERIES,
  ENTRY_TEMPLATE_LIMIT_CASE,
  SCALE_BREAK,
  INCOME_STATEMENT_TREND,
];

export const RECURRING_CASES: readonly SharedCase[] = [
  RECURRING_MONTH_END,
  RECURRING_LEAP_YEARLY,
  RECURRING_WEEKEND_HELD,
  RECURRING_MISSED_MONTH,
  RECURRING_ENTERED_BY_HAND,
  RECURRING_ENTERED_AHEAD,
];

const SHARED_STARTS_ON = '2024-01-01';

const earlierDay = (first: string, second: string): string => (first < second ? first : second);

const startsOnOf = (part: EdgePart, referenceDate: string): string =>
  ({
    'future-and-backdated': daysAfter(referenceDate, -BACKDATE_SPAN_DAYS),
    'large-amounts': '2024-01-01',
    'sparse-time-series': '2020-01-01',
    'entry-template-limit': '2024-01-01',
    'scale-break': '2024-01-01',
    'income-statement-trend': '2024-01-01',
    'recurring-entries': earlierDay(SHARED_STARTS_ON, monthsAfter(calendarMonth(referenceDate).from, -2)),
  })[part];

export type EdgeBooks = {
  readonly parts: readonly { readonly part: EdgePart | undefined; readonly books: LogicalBooks; readonly corrections: readonly EntryCorrection[] }[];
  readonly cases: readonly Case[];
};

function describeEntry(entry: Entry): string {
  const lines = entry.lines
    .map((line) => `${line.side} ${line.accountName} ${String(line.amount)}`)
    .join(', ');
  const reversal = isReversal(entry) ? ' (Reversal)' : '';
  return `${entry.entryDate} ${JSON.stringify(entry.title)}${reversal}: ${lines}`;
}

const templateOf = ({ title, memo, repeat, lines }: TakenTemplate): ExpectedTemplate => ({
  title,
  memo,
  repeat,
  lines: lines.map(({ account, side, amount }) => ({
    account,
    side,
    amount: amount === null ? null : moneyToMinorUnits(amount),
  })),
});

function recorded(
  { id, purpose }: { readonly id: string; readonly purpose: string },
  seedUser: string,
  taken: Taken,
  expected: readonly Expectation[],
): Case {
  const named = [
    ...taken.entries.flatMap((entry) => entry.lines.map((line) => line.accountName)),
    ...taken.templates.flatMap((template) => template.lines.flatMap(({ account }) => (account === null ? [] : [account.name]))),
    ...taken.budgets.flatMap((budget) => budget.lines.map(({ account }) => account.name)),
  ];
  return {
    id,
    purpose,
    seedUser,
    accounts: [
      ...new Set([
        ...taken.groups.map((group) => group.name),
        ...taken.accounts.map((account) => account.name),
        ...named,
      ]),
    ],
    entries: taken.entries.map(describeEntry),
    templates: taken.templates.map((template) => describeTemplate(templateOf(template))),
    budgets: taken.budgets.map(
      ({ month, lines }) =>
        `${month}: ${lines.map(({ account, amount }) => `${account.name} ${String(moneyToMinorUnits(amount))}`).join(', ')}`,
    ),
    days: [...new Set(taken.entries.map((entry) => entry.entryDate))].toSorted(),
    expected,
  };
}

export function generateEdge({
  seed,
  referenceDate,
  language,
}: Pick<RunParameters, 'seed' | 'referenceDate' | 'language'>): Result<EdgeBooks, DomainError> {
  return resultOf(() => {
    const edge = VOCABULARY[language].edge;
    const scope = (book: Book): OwnScope => ({
      book,
      text: (key) => edge[key],
      referenceDate,
      language,
    });
    const cases: Case[] = [];

    const buildOverCommon = (book: Book, seedUser: string, built: readonly SharedCase[]): void => {
      const common = {
        wallet: book.account('asset', edge.wallet),
        income: book.account('revenue', edge.income),
        spending: book.account('expense', edge.spending),
      };
      book.take();
      for (const each of built) {
        const expected = each.build({ ...scope(book), common });
        cases.push(recorded(each, seedUser, book.take(), expected));
      }
    };

    const shared = createBook({ seed, startsOn: SHARED_STARTS_ON, referenceDate, language });
    buildOverCommon(shared, seedSubject('edge', language), SHARED_CASES);

    const parts: EdgeBooks['parts'][number][] = [{ part: undefined, books: shared.finish(), corrections: shared.corrections() }];
    for (const part of EDGE_PARTS) {
      const book = createBook({ seed, startsOn: startsOnOf(part, referenceDate), referenceDate, language });
      if (part === 'recurring-entries') {
        buildOverCommon(book, seedSubject('edge', language, part), RECURRING_CASES);
      }
      for (const each of OWN_CASES.filter((own) => own.part === part)) {
        const expected = each.build(scope(book));
        cases.push(recorded(each, seedSubject('edge', language, part), book.take(), expected));
      }
      parts.push({ part, books: book.finish(), corrections: book.corrections() });
    }

    return { parts, cases };
  });
}
