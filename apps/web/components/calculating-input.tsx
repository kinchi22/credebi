'use client';

import { useTranslations } from 'next-intl';
import { type Money } from '@repo/contracts';
import { moneyToMinorUnits } from '@repo/core/money';
import { typeClasses } from '@repo/ui/type-classes';
import { useState, type ComponentPropsWithRef, type KeyboardEvent, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { calculatedAmount, type ZeroAmount } from './calculated-amount';
import { duringComposition } from './composition';
import { CONTROL } from './control-classes';
import { useFormLocked } from './use-form-lock';

type CalculatingInputProps = Omit<
  ComponentPropsWithRef<'input'>,
  'value' | 'type' | 'inputMode' | 'disabled' | 'className' | 'onChange' | 'onBlur' | 'onKeyDown'
> & {
  readonly value: string;
  readonly zero?: ZeroAmount;
  readonly onAmountChange: (amount: string) => void;
};

export function CalculatingInput({ value, zero, onAmountChange, ...input }: CalculatingInputProps): ReactNode {
  const t = useTranslations('amountField');
  const locked = useFormLocked();
  const [announced, setAnnounced] = useState<Money>();

  const calculate = (): Money | undefined => {
    const amount = calculatedAmount(value, zero);
    if (amount !== undefined) {
      onAmountChange(String(moneyToMinorUnits(amount)));
    }
    return amount;
  };

  const calculateOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter' || duringComposition(event.nativeEvent, false) !== 'none') {
      return;
    }
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    const amount = calculate();
    if (amount !== undefined) {
      event.preventDefault();
      setAnnounced(amount);
    }
  };

  return (
    <>
      <input
        {...input}
        value={value}
        onChange={(event) => {
          setAnnounced(undefined);
          onAmountChange(event.target.value);
        }}
        onBlur={calculate}
        onKeyDown={calculateOnEnter}
        type="text"
        inputMode="numeric"
        disabled={locked}
        className={`${CONTROL} w-full min-w-0 text-right ${typeClasses.figure}`}
      />
      <p role="status" className="sr-only">
        {announced === undefined ? '' : t('calculated', { amount: formatAmount(announced) })}
      </p>
    </>
  );
}
