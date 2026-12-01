import { yearText } from './month-text';

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const localDayOf = (date: Date): string =>
  `${yearText(date.getFullYear())}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
