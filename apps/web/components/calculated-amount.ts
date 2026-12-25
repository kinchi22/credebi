import { amountTextSchema } from '@repo/contracts';
import { evaluateAmountExpression, isAmountExpression, isZeroMoney, moneyToMinorUnits } from '@repo/core/money';

export function calculatedText(text: string): string {
  if (!isAmountExpression(text)) {
    return text;
  }
  const amount = evaluateAmountExpression(text);
  return amount.ok && !isZeroMoney(amount.value) ? String(moneyToMinorUnits(amount.value)) : text;
}

export function isRefusedText(text: string): boolean {
  return text !== '' && !amountTextSchema.safeParse(text).success;
}

export function holdsExpression(amounts: readonly unknown[]): boolean {
  return amounts.some((amount) => isAmountExpression(String(amount)));
}
