import {
  dateOf,
  daysAfter,
  lastDateOfMonth,
  monthOf,
  monthsAfter,
  yearOf,
} from '@repo/core/entries';

export type Event = {
  readonly day: number;
  readonly sequence: number;
  readonly run: () => void;
};

export type MonthFrame = {
  readonly calendar: number;
  readonly last: number;
  readonly dateOn: (day: number) => string;
  readonly schedule: (day: number, run: () => void) => void;
  readonly events: Event[];
  readonly lastDayUpTo: (referenceDate: string) => number;
  readonly prorate: (count: number, lastDay: number) => number;
};

export function createMonthFrame(startsOn: string, month: number, until?: string): MonthFrame {
  const first = monthsAfter(startsOn, month);
  const last = lastDateOfMonth(yearOf(first), monthOf(first) - 1);
  const dateOn = (day: number): string => daysAfter(first, Math.min(day, last) - 1);
  const events: Event[] = [];
  return {
    calendar: monthOf(first),
    last,
    dateOn,
    events,
    schedule: (day, run) => {
      if (until === undefined || dateOn(day) <= until) {
        events.push({ day: Math.min(day, last), sequence: events.length, run });
      }
    },
    lastDayUpTo: (referenceDate) => (dateOn(last) <= referenceDate ? last : dateOf(referenceDate)),
    prorate: (count, lastDay) => Math.round((count * lastDay) / last),
  };
}

export function runInDayOrder(events: Event[]): void {
  while (events.length > 0) {
    events.sort((first, second) => first.day - second.day || first.sequence - second.sequence);
    events.shift()?.run();
  }
}
