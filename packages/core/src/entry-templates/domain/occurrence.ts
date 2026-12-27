import { type RepeatEvery, type RepeatRule, type Weekend } from '@repo/contracts';
import { calendarDay, dateOf, daysAfter, lastDateOfMonth, monthOf, yearOf } from '../../entries/domain/search-range';

const MONTHS_IN_A_TURN: Readonly<Record<RepeatEvery, number>> = { month: 1, year: 12 };

const SHORT_OF_A_LONG_MONTH = 31;
const FEBRUARY = 2;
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
    ? last < SHORT_OF_A_LONG_MONTH
    : monthOf(firstDay) === FEBRUARY && last === DATE_OF_COMMON_FEBRUARY;
}

export function scheduledDay({ every, firstDay, monthEnd }: RepeatRule, turn: number): string {
  const year = yearOf(firstDay);
  const monthIndex = monthOf(firstDay) - 1 + turn * MONTHS_IN_A_TURN[every];
  const last = lastDateOfMonth(year, monthIndex);
  return calendarDay(year, monthIndex, monthEnd ? last : Math.min(dateOf(firstDay), last));
}

function offWeekend(day: string, weekend: Weekend): string {
  const offsets = DAYS_OFF_THE_WEEKEND[new Date(day).getUTCDay()];
  if (weekend === 'stay' || offsets === undefined) {
    return day;
  }
  const moved = daysAfter(day, offsets[weekend]);
  return monthOf(moved) === monthOf(day) ? moved : daysAfter(day, offsets[OTHER_WAY[weekend]]);
}

export const occurrenceDay = (rule: RepeatRule, turn: number): string =>
  offWeekend(scheduledDay(rule, turn), rule.weekend);
