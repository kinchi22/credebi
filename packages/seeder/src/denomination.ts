import { type Language, type Money } from '@repo/contracts';
import { moneyToMinorUnits } from '@repo/core/money';
import { type Ledger } from './ledger';
import { SCALES } from './scales';

export type Denomination = {
  readonly amount: (base: number) => Money;
  readonly scaled: (value: Money, numerator: number, denominator: number) => Money;
  readonly atLeastOneStep: (value: Money) => Money;
};

export function createDenomination(language: Language, ledger: Ledger): Denomination {
  const { factor, step } = SCALES[language];
  const toStep = (value: Money): Money => ledger.scale(ledger.scale(value, 1, step), step, 1);
  const atLeastOneStep = (value: Money): Money =>
    moneyToMinorUnits(value) < step ? ledger.of(step) : value;
  return {
    amount: (base) => atLeastOneStep(toStep(ledger.scale(ledger.of(base), factor, 1))),
    scaled: (value, numerator, denominator) =>
      ledger.scale(ledger.scale(value, numerator, denominator * step), step, 1),
    atLeastOneStep,
  };
}
