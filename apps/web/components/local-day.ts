import { type DayRange } from '@repo/core/entries';
import { yearText } from './month-text';

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const localDayOf = (date: Date): string =>
  `${yearText(date.getFullYear())}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;

const HOUR = 3_600_000;

const WESTMOST_OFFSET = -12 * HOUR;
const EASTMOST_OFFSET = 14 * HOUR;

const utcDayAt = (instant: number): string => new Date(instant).toISOString().slice(0, 'YYYY-MM-DD'.length);

export const daysOnEarthAt = (now: Date): DayRange => ({
  from: utcDayAt(now.getTime() + WESTMOST_OFFSET),
  to: utcDayAt(now.getTime() + EASTMOST_OFFSET),
});
