'use client';

import { useTranslations } from 'next-intl';
import { ENTRY_FORM_FIELDS, type Money } from '@repo/contracts';
import { moneyToMinorUnits } from '@repo/core/money';
import { typeClasses } from '@repo/ui/type-classes';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { calculatedAmount, isRefusedText } from './calculated-amount';
import { duringComposition } from './composition';
import { CONTROL } from './control-classes';
import { useFormLocked } from './use-form-lock';

type AmountInputProps = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly optional?: boolean;
  readonly fillable?: boolean;
  readonly onAmountChange: (amount: string) => void;
};

export function AmountInput({
  id,
  label,
  value,
  optional = false,
  fillable = false,
  onAmountChange,
}: AmountInputProps): ReactNode {
  const t = useTranslations('amountField');
  const locked = useFormLocked();
  const field = useRef<HTMLInputElement>(null);
  const [announced, setAnnounced] = useState<Money>();
  const refusal = !fillable && isRefusedText(value) ? t('invalid') : '';

  useLayoutEffect(() => {
    field.current?.setCustomValidity(refusal);
  }, [refusal]);

  const calculate = (): Money | undefined => {
    const amount = calculatedAmount(value);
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
        ref={field}
        id={id}
        aria-label={label}
        name={ENTRY_FORM_FIELDS.amount}
        value={value}
        onChange={(event) => {
          setAnnounced(undefined);
          onAmountChange(event.target.value);
        }}
        onBlur={calculate}
        onKeyDown={calculateOnEnter}
        type="text"
        inputMode="numeric"
        required={!optional && !fillable}
        disabled={locked}
        className={`${CONTROL} w-full min-w-0 text-right ${typeClasses.figure}`}
      />
      <p role="status" className="sr-only">
        {announced === undefined ? '' : t('calculated', { amount: formatAmount(announced) })}
      </p>
    </>
  );
}
