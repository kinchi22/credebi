import { type Money } from '@repo/contracts';
import { scaleMoney } from '@repo/core/money';

export function isWholeStep(amount: Money, step: number): boolean {
  const units = scaleMoney(amount, 1, step);
  if (!units.ok) {
    return false;
  }
  const back = scaleMoney(units.value, step, 1);
  return back.ok && back.value === amount;
}
