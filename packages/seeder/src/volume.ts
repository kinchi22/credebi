import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { MIN_ACCOUNTS } from './dense-chart';
import { CAR_MONTH, MOST_FIXED_ENTRIES_PER_MONTH } from './dense-schedule';

export type Volume = {
  readonly months: number;
  readonly accounts: number;
  readonly entries: number;
};

export const COMPLEX_VOLUME: Volume = { months: 60, accounts: 70, entries: 8000 };
export const ILLUSTRATIVE_VOLUME: Volume = { months: 120, accounts: 200, entries: 50000 };

export const MIN_MONTHS = 2 * CAR_MONTH;
export const MAX_MONTHS = 600;
export const MAX_ACCOUNTS = 2000;
export const MAX_ENTRIES = 1_000_000;

export const isWhole = (value: unknown): value is number => Number.isSafeInteger(value);

const refuse = (message: string): Result<Volume, DomainError> =>
  err(domainError('INVALID_INPUT', message));

export function checkVolume(candidate: Readonly<Record<keyof Volume, unknown>>): Result<Volume, DomainError> {
  const { months, accounts, entries } = candidate;
  if (!isWhole(months) || months < MIN_MONTHS || months > MAX_MONTHS) {
    return refuse(`Months is a whole number from ${String(MIN_MONTHS)} to ${String(MAX_MONTHS)}.`);
  }
  if (!isWhole(accounts) || accounts < MIN_ACCOUNTS || accounts > MAX_ACCOUNTS) {
    return refuse(`Accounts is a whole number from ${String(MIN_ACCOUNTS)} to ${String(MAX_ACCOUNTS)}.`);
  }
  const fewest = MOST_FIXED_ENTRIES_PER_MONTH * months;
  if (!isWhole(entries) || entries < fewest || entries > MAX_ENTRIES) {
    return refuse(
      `Entries is a whole number from ${String(fewest)}, ${String(MOST_FIXED_ENTRIES_PER_MONTH)} for each month, to ${String(MAX_ENTRIES)}.`,
    );
  }
  return ok({ months, accounts, entries });
}

export function readVolume(stored: unknown): Volume | undefined {
  if (typeof stored !== 'object' || stored === null) {
    return undefined;
  }
  const checked = checkVolume({
    months: Reflect.get(stored, 'months'),
    accounts: Reflect.get(stored, 'accounts'),
    entries: Reflect.get(stored, 'entries'),
  });
  return checked.ok ? checked.value : undefined;
}
