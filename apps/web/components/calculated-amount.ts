import { type Money } from '@repo/contracts';
import { isAmountExpression, isZeroMoney, moneyToMinorUnits, readAmountText } from '@repo/core/money';

export type ZeroAmount = 'accepted' | 'refused';

export function calculatedAmount(text: string, zero: ZeroAmount = 'refused'): Money | undefined {
  if (!isAmountExpression(text)) {
    return undefined;
  }
  const amount = readAmountText(text);
  return amount.ok && (zero === 'accepted' || !isZeroMoney(amount.value)) ? amount.value : undefined;
}

export function calculatedText(text: string, zero?: ZeroAmount): string {
  const amount = calculatedAmount(text, zero);
  return amount === undefined ? text : String(moneyToMinorUnits(amount));
}

export function isRefusedText(text: string): boolean {
  return text !== '' && (isAmountExpression(text) || !readAmountText(text).ok);
}

export function holdsExpression(amounts: readonly unknown[]): boolean {
  return amounts.some((amount) => isAmountExpression(String(amount)));
}
