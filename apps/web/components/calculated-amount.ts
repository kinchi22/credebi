import { type Money } from '@repo/contracts';
import { isAmountExpression, isZeroMoney, moneyToMinorUnits, readAmountText } from '@repo/core/money';

export function calculatedAmount(text: string): Money | undefined {
  if (!isAmountExpression(text)) {
    return undefined;
  }
  const amount = readAmountText(text);
  return amount.ok && !isZeroMoney(amount.value) ? amount.value : undefined;
}

export function calculatedText(text: string): string {
  const amount = calculatedAmount(text);
  return amount === undefined ? text : String(moneyToMinorUnits(amount));
}

export function isRefusedText(text: string): boolean {
  return text !== '' && (isAmountExpression(text) || !readAmountText(text).ok);
}

export function holdsExpression(amounts: readonly unknown[]): boolean {
  return amounts.some((amount) => isAmountExpression(String(amount)));
}
