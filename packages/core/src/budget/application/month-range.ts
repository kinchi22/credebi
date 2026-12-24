import { calendarMonthSchema, domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { monthAfter } from '../../entries/domain/assets-and-liabilities-trend';
import { calendarMonth, type DayRange } from '../../entries/domain/search-range';

export function monthRange(month: string): Result<DayRange, DomainError> {
  return calendarMonthSchema.safeParse(month).success
    ? ok(calendarMonth(`${month}-01`))
    : err(domainError('INVALID_INPUT', `"${month}" is not a month.`));
}

export function monthBefore(month: string): string | null {
  const before = monthAfter(month, -1);
  return calendarMonthSchema.safeParse(before).success ? before : null;
}
