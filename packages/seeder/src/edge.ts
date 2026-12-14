import { type DomainError, type Result } from '@repo/contracts';
import { daysAfter, isReversal, type Entry } from '@repo/core/entries';
import { type EntryCorrection, type LogicalBooks } from './books';
import {
  ACTIVE_PERIOD_BOUNDARIES,
  EMPTY_GROUPS_AND_UNGROUPED,
  LARGE_AMOUNTS,
  SHARES_BEYOND_RANGE,
  SPARSE_TIME_SERIES,
  ZERO_AND_NEGATIVE_BALANCES,
  ZERO_DENOMINATOR,
} from './edge-cases-accounts';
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
import { LONG_TEXT, MULTILINGUAL_TEXT } from './edge-cases-text';
import { createBook, resultOf, type Book, type Taken } from './edge-book';
import { EDGE_PARTS, type Case, type EdgePart, type Expectation } from './edge-catalog';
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
];

export const OWN_CASES: readonly OwnCase[] = [FUTURE_AND_BACKDATED, LARGE_AMOUNTS, SPARSE_TIME_SERIES];

const SHARED_STARTS_ON = '2024-01-01';

const startsOnOf = (part: EdgePart, referenceDate: string): string =>
  ({
    'future-and-backdated': daysAfter(referenceDate, -BACKDATE_SPAN_DAYS),
    'large-amounts': '2024-01-01',
    'sparse-time-series': '2020-01-01',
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

function recorded(
  { id, purpose }: { readonly id: string; readonly purpose: string },
  seedUser: string,
  taken: Taken,
  expected: readonly Expectation[],
): Case {
  const named = taken.entries.flatMap((entry) => entry.lines.map((line) => line.accountName));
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

    const shared = createBook({ seed, startsOn: SHARED_STARTS_ON, referenceDate, language });
    const common = {
      wallet: shared.account('asset', edge.wallet),
      income: shared.account('revenue', edge.income),
      spending: shared.account('expense', edge.spending),
    };
    shared.take();
    const sharedUser = seedSubject('edge', language);
    for (const each of SHARED_CASES) {
      const expected = each.build({ ...scope(shared), common });
      cases.push(recorded(each, sharedUser, shared.take(), expected));
    }

    const parts: EdgeBooks['parts'][number][] = [{ part: undefined, books: shared.finish(), corrections: shared.corrections() }];
    for (const part of EDGE_PARTS) {
      const book = createBook({ seed, startsOn: startsOnOf(part, referenceDate), referenceDate, language });
      for (const each of OWN_CASES.filter((own) => own.part === part)) {
        const expected = each.build(scope(book));
        cases.push(recorded(each, seedSubject('edge', language, part), book.take(), expected));
      }
      parts.push({ part, books: book.finish(), corrections: book.corrections() });
    }

    return { parts, cases };
  });
}
