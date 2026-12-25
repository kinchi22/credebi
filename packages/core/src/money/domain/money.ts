import {
  domainError,
  err,
  ok,
  type DomainError,
  type Money,
  type Result,
} from '@repo/contracts';

export const MONEY_ZERO = 0 as Money;

export function money(minorUnits: number): Result<Money, DomainError> {
  if (!Number.isSafeInteger(minorUnits)) {
    return err(
      domainError(
        'INVALID_INPUT',
        'An amount must be a whole number of minor units within the safe integer range.',
      ),
    );
  }
  return ok(minorUnits as Money);
}

export function moneyToMinorUnits(amount: Money): number {
  return amount;
}

export function negateMoney(amount: Money): Money {
  const negated = -moneyToMinorUnits(amount);
  return (negated === 0 ? MONEY_ZERO : negated) as Money;
}

export function isZeroMoney(amount: Money): boolean {
  return amount === MONEY_ZERO;
}

export function addMoney(left: Money, right: Money): Result<Money, DomainError> {
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    return err(
      domainError('INVALID_INPUT', 'The sum of these amounts is outside the safe integer range.'),
    );
  }
  return ok(total as Money);
}

export function sumMoney(amounts: readonly Money[]): Result<Money, DomainError> {
  let total: Money = MONEY_ZERO;
  for (const amount of amounts) {
    const next = addMoney(total, amount);
    if (!next.ok) {
      return next;
    }
    total = next.value;
  }
  return ok(total);
}

export function roundedQuotient(dividend: bigint, divisor: bigint): bigint {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  const twiceRemainder = (remainder < 0n ? -remainder : remainder) * 2n;
  const away = twiceRemainder >= divisor ? (dividend < 0n ? -1n : 1n) : 0n;
  return quotient + away;
}

export function scaleMoney(
  amount: Money,
  numerator: number,
  denominator: number,
): Result<Money, DomainError> {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    return err(
      domainError(
        'INVALID_INPUT',
        'A scale is a whole numerator over a positive whole denominator.',
      ),
    );
  }
  const scaled = Number(roundedQuotient(BigInt(amount) * BigInt(numerator), BigInt(denominator)));
  if (!Number.isSafeInteger(scaled)) {
    return err(
      domainError('INVALID_INPUT', 'The scaled amount is outside the safe integer range.'),
    );
  }
  return ok(scaled as Money);
}

export function roundUpToMultiple(amount: Money, multiple: Money): Result<Money, DomainError> {
  if (moneyToMinorUnits(multiple) <= 0) {
    return err(domainError('INVALID_INPUT', 'An amount is rounded up to a positive multiple.'));
  }
  const step = BigInt(multiple);
  const value = BigInt(amount);
  const remainder = ((value % step) + step) % step;
  const rounded = Number(remainder === 0n ? value : value + step - remainder);
  if (!Number.isSafeInteger(rounded)) {
    return err(
      domainError('INVALID_INPUT', 'The rounded amount is outside the safe integer range.'),
    );
  }
  return ok(rounded as Money);
}
