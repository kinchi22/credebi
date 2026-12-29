import { type Money } from '@repo/contracts';

export const NO_AMOUNT = '\u2014';

export function formatAmount(amount: Money): string {
  return amount.toLocaleString('en-US', { maximumFractionDigits: 0 });
}
