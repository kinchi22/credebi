import { type Money } from '@repo/contracts';
import { isZeroMoney, moneyToMinorUnits } from '../../money/domain/money';

export function shareOfTotal(total: Money, typeTotal: Money): number | undefined {
  if (isZeroMoney(typeTotal)) {
    return undefined;
  }
  return (moneyToMinorUnits(total) / moneyToMinorUnits(typeTotal)) * 100;
}
