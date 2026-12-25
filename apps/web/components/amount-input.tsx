'use client';

import { useTranslations } from 'next-intl';
import { ENTRY_FORM_FIELDS, moneySchema } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { calculatedText, isRefusedText } from './calculated-amount';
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
  const [announced, setAnnounced] = useState<string>();
  const refusal = !fillable && isRefusedText(value) ? t('invalid') : '';

  useLayoutEffect(() => {
    field.current?.setCustomValidity(refusal);
  }, [refusal]);

  const calculate = (): string | undefined => {
    const calculated = calculatedText(value);
    if (calculated === value) {
      return undefined;
    }
    onAmountChange(calculated);
    return calculated;
  };

  const calculateOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
      return;
    }
    const calculated = calculate();
    if (calculated !== undefined) {
      event.preventDefault();
      setAnnounced(calculated);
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
        {announced === undefined ? '' : t('calculated', { amount: formatAmount(moneySchema.parse(Number(announced))) })}
      </p>
    </>
  );
}
