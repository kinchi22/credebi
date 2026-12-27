import { type RepeatRule, type Weekend } from '@repo/contracts';
import { calendarMonth, monthsAfter } from '@repo/core/entries';
import { type RecurringExpectation } from './edge-catalog';
import { type TemplateLine } from './edge-book';
import { type SharedCase, type SharedScope } from './edge-spec';
import { type EdgeTextKey } from './vocabulary-types';

const AMOUNT = 50;

const monthly = (firstDay: string, { monthEnd = false, weekend = 'stay' }: { monthEnd?: boolean; weekend?: Weekend } = {}): RepeatRule => ({
  every: 'month',
  firstDay,
  monthEnd,
  weekend,
});

const yearly = (firstDay: string): RepeatRule => ({ every: 'year', firstDay, monthEnd: false, weekend: 'stay' });

type Recurrence = {
  readonly key: EdgeTextKey;
  readonly repeat: RepeatRule;
  readonly shows: string;
  readonly enteredOn?: string;
  readonly enteredAs?: (title: string) => string;
  readonly enteredAmount?: number;
};

function recurring(
  { book, text, common: { wallet, spending }, referenceDate }: SharedScope,
  recurrences: readonly Recurrence[],
): readonly RecurringExpectation[] {
  const rows = recurrences.map(
    ({ key, repeat, shows, enteredOn, enteredAs = (title) => title, enteredAmount = AMOUNT }) => {
      const title = text(key);
      const lines: readonly TemplateLine[] = [
        { account: spending, side: 'debit', amount: AMOUNT },
        { account: wallet, side: 'credit', amount: AMOUNT },
      ];
      book.template(title, '', lines, repeat);
      if (enteredOn !== undefined) {
        book.move(enteredOn, enteredAs(title), spending, wallet, enteredAmount);
      }
      return { title, day: shows, due: shows <= referenceDate };
    },
  );
  return [{ kind: 'recurring', on: referenceDate, rows }];
}

const monthStart = (referenceDate: string, offset: number): string =>
  monthsAfter(calendarMonth(referenceDate).from, offset);

export const RECURRING_MONTH_END: SharedCase = {
  id: 'recurring-month-end',
  purpose:
    'Monthly Recurring entries at the end of a month. One repeats on the last day of the month and one on day 30, both entered for November 2025, so they part in December. One repeats on day 31, entered for January 2026, so February shows its last day.',
  build: (scope) =>
    recurring(scope, [
      { key: 'rcLastDayTitle', repeat: monthly('2025-11-30', { monthEnd: true }), enteredOn: '2025-11-30', shows: '2025-12-31' },
      { key: 'rcDayThirtyTitle', repeat: monthly('2025-11-30'), enteredOn: '2025-11-30', shows: '2025-12-30' },
      { key: 'rcDayThirtyOneTitle', repeat: monthly('2026-01-31'), enteredOn: '2026-01-31', shows: '2026-02-28' },
    ]),
};

export const RECURRING_LEAP_YEARLY: SharedCase = {
  id: 'recurring-leap-yearly',
  purpose:
    'Yearly Recurring entries of February 29, entered for 2024, 2025 and 2027. A common year shows February 28, and the leap year 2028 shows February 29 again.',
  build: (scope) =>
    recurring(scope, [
      { key: 'rcLeapFirstTitle', repeat: yearly('2024-02-29'), enteredOn: '2024-02-29', shows: '2025-02-28' },
      { key: 'rcLeapSecondTitle', repeat: yearly('2024-02-29'), enteredOn: '2025-02-28', shows: '2026-02-28' },
      { key: 'rcLeapAgainTitle', repeat: yearly('2024-02-29'), enteredOn: '2027-02-28', shows: '2028-02-29' },
    ]),
};

export const RECURRING_WEEKEND_HELD: SharedCase = {
  id: 'recurring-weekend-held-in-month',
  purpose:
    'Monthly Recurring entries on a Saturday whose weekend move would leave the month, so it goes the other way. Weekday after on 31 October 2026 shows 30 October, and weekday before on 1 May 2027 shows 3 May.',
  build: (scope) =>
    recurring(scope, [
      { key: 'rcWeekendAfterTitle', repeat: monthly('2026-10-31', { weekend: 'after' }), shows: '2026-10-30' },
      { key: 'rcWeekendBeforeTitle', repeat: monthly('2027-05-01', { weekend: 'before' }), shows: '2027-05-03' },
    ]),
};

export const RECURRING_MISSED_MONTH: SharedCase = {
  id: 'recurring-missed-month',
  purpose:
    'A monthly Recurring entry last entered three months before the reference date. The month after it is missed, and stays shown and due instead of the current one.',
  build: (scope) => {
    const firstDay = monthStart(scope.referenceDate, -3);
    return recurring(scope, [
      { key: 'rcMissedTitle', repeat: monthly(firstDay), enteredOn: firstDay, shows: monthStart(scope.referenceDate, -2) },
    ]);
  },
};

export const RECURRING_ENTERED_BY_HAND: SharedCase = {
  id: 'recurring-entered-by-hand',
  purpose:
    'A monthly Recurring entry whose Occurrence of the month of the reference date was entered by hand, under the same Title, in capitals where the Language has them, and with another amount. It counts, so the next month is shown.',
  build: (scope) =>
    recurring(scope, [
      {
        key: 'rcByHandTitle',
        repeat: monthly(monthStart(scope.referenceDate, 0)),
        enteredOn: scope.referenceDate,
        enteredAs: (title) => title.toUpperCase(),
        enteredAmount: AMOUNT + 15,
        shows: monthStart(scope.referenceDate, 1),
      },
    ]),
};

export const RECURRING_ENTERED_AHEAD: SharedCase = {
  id: 'recurring-entered-ahead',
  purpose:
    'A monthly Recurring entry with an Entry of the same Title dated two months after the reference date. It counts, so the month after that one is shown.',
  build: (scope) =>
    recurring(scope, [
      {
        key: 'rcAheadTitle',
        repeat: monthly(monthStart(scope.referenceDate, 0)),
        enteredOn: monthStart(scope.referenceDate, 2),
        shows: monthStart(scope.referenceDate, 3),
      },
    ]),
};
