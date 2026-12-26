'use client';

import { useTranslations } from 'next-intl';
import { type Money } from '@repo/contracts';
import { moneyToMinorUnits } from '@repo/core/money';
import { CloseIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useImperativeHandle, useRef, useState, type ComponentPropsWithRef, type KeyboardEvent, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { calculatedAmount, type ZeroAmount } from './calculated-amount';
import { duringComposition } from './composition';
import { CLEAR_AMOUNT_BUTTON, CLEAR_AMOUNT_ROOM, CONTROL } from './control-classes';
import { useFormLocked } from './use-form-lock';

type CalculatingInputProps = Omit<
  ComponentPropsWithRef<'input'>,
  'value' | 'type' | 'inputMode' | 'disabled' | 'className' | 'onChange' | 'onBlur' | 'onKeyDown'
> & {
  readonly value: string;
  readonly zero?: ZeroAmount;
  readonly clearable?: boolean;
  readonly onAmountChange: (amount: string) => void;
};

export function CalculatingInput({
  value,
  zero,
  clearable = false,
  onAmountChange,
  ref,
  ...input
}: CalculatingInputProps): ReactNode {
  const t = useTranslations('amountField');
  const locked = useFormLocked();
  const [announced, setAnnounced] = useState<Money>();
  const field = useRef<HTMLInputElement>(null);
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(ref, () => field.current, []);

  const change = (text: string): void => {
    setAnnounced(undefined);
    onAmountChange(text);
  };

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

  const control = (
    <input
      {...input}
      ref={field}
      value={value}
      onChange={(event) => {
        change(event.target.value);
      }}
      onBlur={calculate}
      onKeyDown={calculateOnEnter}
      type="text"
      inputMode="numeric"
      disabled={locked}
      className={`${CONTROL} w-full min-w-0 text-right ${clearable ? CLEAR_AMOUNT_ROOM : ''} ${typeClasses.figure}`}
    />
  );

  return (
    <>
      {clearable ? (
        <div className="relative">
          {control}
          {value === '' ? null : (
            <button
              type="button"
              tabIndex={-1}
              disabled={locked}
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                change('');
                field.current?.focus();
              }}
              className={CLEAR_AMOUNT_BUTTON}
            >
              <CloseIcon />
              <span className="sr-only">{t('clear')}</span>
            </button>
          )}
        </div>
      ) : (
        control
      )}
      <p role="status" className="sr-only">
        {announced === undefined ? '' : t('calculated', { amount: formatAmount(announced) })}
      </p>
    </>
  );
}
