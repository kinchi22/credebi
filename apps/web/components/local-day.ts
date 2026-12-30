import { dayOf } from '@repo/core/accounts';
import { type DayRange } from '@repo/core/entries';
import { yearText } from './month-text';

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const localDayOf = (date: Date): string =>
  `${yearText(date.getFullYear())}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;

const HOUR = 3_600_000;

const WESTMOST_OFFSET = -12 * HOUR;
const EASTMOST_OFFSET = 14 * HOUR;

export const daysOnEarthAt = (now: Date): DayRange => ({
  from: dayOf(new Date(now.getTime() + WESTMOST_OFFSET)),
  to: dayOf(new Date(now.getTime() + EASTMOST_OFFSET)),
});
