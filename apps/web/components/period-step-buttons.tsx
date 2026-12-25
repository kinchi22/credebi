'use client';

import {
  periodStep,
  type DayRange,
  type PeriodDirection,
  type PeriodStep,
  type PresetGranularity,
} from '@repo/core/entries';
import { ChevronIcon } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { focusAfterClick } from './focus-after-click';
import { takesFocusAfterRetry } from './focus-after-retry';
import { placeOf, STEP_FOCUS } from './step-focus';
import { STEP_BUTTON } from './year-stepper';

const DIRECTIONS: readonly PeriodDirection[] = ['previous', 'next'];

const PERIOD_BUTTON = `-my-1.25 ${STEP_BUTTON} aria-disabled:opacity-50 aria-disabled:hover:text-text-muted`;

export type PeriodStepButtonsProps = {
  readonly granularity: PresetGranularity;
  readonly range: DayRange | undefined;
  readonly byDays: boolean;
  readonly onStep: (step: PeriodStep) => void;
};

export function PeriodStepButtons({ granularity, range, byDays, onStep }: PeriodStepButtonsProps): ReactNode {
  const t = useTranslations('periodStep');
  const screen = usePathname();
  const buttons = useRef<Partial<Record<PeriodDirection, HTMLButtonElement | null>>>({});
  const place = placeOf(screen, useSearchParams());

  useLayoutEffect(() => {
    const awaited = STEP_FOCUS.claim(place);
    const button = awaited && buttons.current[awaited.direction];
    if (button && takesFocusAfterRetry(document.activeElement, button)) {
      button.focus(awaited.options);
    }
  }, [place]);

  return (
    <div className="flex">
      {DIRECTIONS.map((direction) => {
        const target = range && periodStep(range, granularity, direction, byDays);
        return (
          <button
            key={direction}
            ref={(element) => {
              buttons.current[direction] = element;
            }}
            type="button"
            aria-label={t(direction)}
            aria-disabled={target === undefined}
            onClick={(event) => {
              if (target === undefined) return;
              const { options } = focusAfterClick(event.detail);
              event.currentTarget.focus(options);
              onStep(target);
              const form = event.currentTarget.form;
              if (form === null || form.matches(':invalid')) return;
              STEP_FOCUS.expect({ place: placeOf(screen, new FormData(form)), direction, options }, place);
            }}
            onBlur={(event) => {
              if (event.relatedTarget !== null) STEP_FOCUS.forget();
            }}
            className={PERIOD_BUTTON}
          >
            <span className={direction === 'previous' ? 'inline-flex rotate-180' : 'inline-flex'}>
              <ChevronIcon />
            </span>
          </button>
        );
      })}
    </div>
  );
}
