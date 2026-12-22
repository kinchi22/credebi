import { type EntryTemplateOutput, type Money } from '@repo/contracts';
import { sumMoney } from '@repo/core/money';
import { formatAmount } from './amount';
import { hasOneLinePerSide } from './entry-lines';

const NO_AMOUNT = String.fromCodePoint(0x2014);

export const amountEitherLineGives = (template: EntryTemplateOutput): Money | undefined =>
  template.lines.find((line) => line.amount !== null)?.amount ?? undefined;

function givenAmount(template: EntryTemplateOutput): Money | undefined {
  if (hasOneLinePerSide(template)) {
    return amountEitherLineGives(template);
  }
  const debits: Money[] = [];
  for (const { side, amount } of template.lines) {
    if (amount === null) {
      return undefined;
    }
    if (side === 'debit') {
      debits.push(amount);
    }
  }
  if (debits.length === 0) {
    return undefined;
  }
  const total = sumMoney(debits);
  return total.ok ? total.value : undefined;
}

export function templateAmountText(template: EntryTemplateOutput): string {
  const amount = givenAmount(template);
  return amount === undefined ? NO_AMOUNT : formatAmount(amount);
}
