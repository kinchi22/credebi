'use client';

import { ChevronIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import type { ReactNode } from 'react';
import { BARE_ICON_BUTTON } from './control-classes';

export const STEP_BUTTON = `size-8 ${BARE_ICON_BUTTON} disabled:opacity-50`;

export type YearStepperProps = {
  readonly title: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
  readonly onPrevious: (() => void) | undefined;
  readonly onNext: (() => void) | undefined;
};

export function YearStepper({ title, previousLabel, nextLabel, onPrevious, onNext }: YearStepperProps): ReactNode {
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        aria-label={previousLabel}
        disabled={onPrevious === undefined}
        onClick={onPrevious}
        className={STEP_BUTTON}
      >
        <span className="inline-flex rotate-180">
          <ChevronIcon />
        </span>
      </button>
      <span className={`${typeClasses.date} font-semibold text-text`}>{title}</span>
      <button
        type="button"
        aria-label={nextLabel}
        disabled={onNext === undefined}
        onClick={onNext}
        className={STEP_BUTTON}
      >
        <ChevronIcon />
      </button>
    </div>
  );
}
