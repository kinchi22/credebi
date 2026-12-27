import {
  domainError,
  err,
  LAST_CALENDAR_DAY,
  ok,
  type DomainError,
  type RepeatEvery,
  type RepeatRule,
  type Result,
  type Weekend,
} from '@repo/contracts';
import {
  calendarMonth,
  dateOf,
  daysAfter,
  lastDateOfMonth,
  monthOf,
  monthsAfter,
  weekdayOf,
  yearOf,
} from '../../entries/domain/search-range';

const MONTHS_IN_A_TURN: Readonly<Record<RepeatEvery, number>> = { month: 1, year: 12 };

const DAYS_IN_A_LONG_MONTH = 31;
const DATE_OF_COMMON_FEBRUARY = 28;
const SATURDAY = 6;
const SUNDAY = 0;

type Move = Exclude<Weekend, 'stay'>;

const DAYS_OFF_THE_WEEKEND: Readonly<Record<number, Readonly<Record<Move, number>>>> = {
  [SATURDAY]: { before: -1, after: 2 },
  [SUNDAY]: { before: -2, after: 1 },
};

const OTHER_WAY: Readonly<Record<Move, Move>> = { before: 'after', after: 'before' };

export function monthEndDiffers(every: RepeatEvery, firstDay: string): boolean {
  const last = lastDateOfMonth(yearOf(firstDay), monthOf(firstDay) - 1);
  if (dateOf(firstDay) !== last) {
    return false;
  }
  return every === 'month'
    ? last < DAYS_IN_A_LONG_MONTH
    : last === DATE_OF_COMMON_FEBRUARY;
}

export function scheduledDay({ every, firstDay, monthEnd }: RepeatRule, turn: number): string {
  const day = monthsAfter(firstDay, turn * MONTHS_IN_A_TURN[every]);
  return monthEnd ? calendarMonth(day).to : day;
}

function offWeekend(day: string, weekend: Weekend): string {
  const offsets = DAYS_OFF_THE_WEEKEND[weekdayOf(day)];
  if (weekend === 'stay' || offsets === undefined) {
    return day;
  }
  const moved = daysAfter(day, offsets[weekend]);
  return monthOf(moved) === monthOf(day) ? moved : daysAfter(day, offsets[OTHER_WAY[weekend]]);
}

const periodOf = (every: RepeatEvery, day: string): number =>
  Math.floor((yearOf(day) * MONTHS_IN_A_TURN.year + monthOf(day) - 1) / MONTHS_IN_A_TURN[every]);

export function shownOccurrence(rule: RepeatRule, latestDay: string | null): Result<string, DomainError> {
  const first = periodOf(rule.every, rule.firstDay);
  const turn = latestDay === null ? 0 : Math.max(0, periodOf(rule.every, latestDay) - first + 1);
  if (first + turn > periodOf(rule.every, LAST_CALENDAR_DAY)) {
    return err(domainError('INVALID_INPUT', 'No Occurrence is left before the calendar ends.'));
  }
  return ok(offWeekend(scheduledDay(rule, turn), rule.weekend));
}
