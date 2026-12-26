'use client';

import { useTranslations } from 'next-intl';
import { ENTRY_FORM_FIELDS } from '@repo/contracts';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { isRefusedText } from './calculated-amount';
import { CalculatingInput } from './calculating-input';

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
  const field = useRef<HTMLInputElement>(null);
  const refusal = !fillable && isRefusedText(value) ? t('invalid') : '';

  useLayoutEffect(() => {
    field.current?.setCustomValidity(refusal);
  }, [refusal]);

  return (
    <CalculatingInput
      ref={field}
      id={id}
      aria-label={label}
      name={ENTRY_FORM_FIELDS.amount}
      value={value}
      onAmountChange={onAmountChange}
      clearable
      required={!optional && !fillable}
    />
  );
}
