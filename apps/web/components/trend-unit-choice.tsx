'use client';

import { TREND_UNIT_FIELD, trendUnitSchema, type TrendUnit } from '@repo/contracts';
import { PRESET_FIELD } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { pathWithQuery } from '../server/return-path';
import { placeOf, UNIT_FOCUS } from './awaited-focus';
import {
  CHOSEN_SEGMENT,
  FIELD,
  PLAIN_OPTION,
  PLAIN_SEGMENT,
  SEGMENT_GROUP,
  SEGMENT_RADIO,
  UNCHOSEN_SEGMENT,
} from './control-classes';
import { TYPED_DIGITS_ATTRIBUTE } from './digit-field';
import { focusAfterClick } from './focus-after-click';
import { takesFocusAfterRetry } from './focus-after-retry';
import { nothingTyped } from './typed-fields';

export type TrendUnitChoiceProps = {
  readonly unit: TrendUnit | undefined;
};

export function TrendUnitChoice({ unit }: TrendUnitChoiceProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  const id = useId();
  const params = useSearchParams();
  const screen = usePathname();
  const router = useRouter();
  const place = placeOf(screen, params);
  const radios = useRef<Partial<Record<TrendUnit, HTMLInputElement | null>>>({});
  const [given, setGiven] = useState(unit);
  const [chosen, setChosen] = useState(unit);
  const [preset, setPreset] = useState<string | null>(null);
  if (given !== unit) {
    setGiven(unit);
    setChosen(unit);
  }

  useLayoutEffect(() => {
    const awaited = UNIT_FOCUS.claim(place);
    const radio = awaited && radios.current[awaited.unit];
    if (radio && takesFocusAfterRetry(document.activeElement, radio)) {
      radio.focus(awaited.options);
    }
  }, [place]);

  const change = (event: ChangeEvent<HTMLInputElement>): void => {
    const { form, value } = event.currentTarget;
    const next = trendUnitSchema.parse(value);
    const { nativeEvent } = event;
    const { options } = focusAfterClick(nativeEvent instanceof MouseEvent ? nativeEvent.detail : 0);
    flushSync(() => {
      setChosen(next);
      setPreset(params.get(PRESET_FIELD));
    });
    if (form === null) {
      return;
    }
    const typed = [...form.querySelectorAll<HTMLInputElement>(`[${TYPED_DIGITS_ATTRIBUTE}]`)];
    if (nothingTyped(typed.map((field) => field.value))) {
      const query = { [TREND_UNIT_FIELD]: next };
      UNIT_FOCUS.expect({ place: placeOf(screen, Object.entries(query)), unit: next, options }, place);
      router.push(pathWithQuery(screen, query));
    } else {
      if (!form.matches(':invalid')) {
        UNIT_FOCUS.expect({ place: placeOf(screen, new FormData(form)), unit: next, options }, place);
      }
      form.requestSubmit();
    }
    setPreset(null);
  };

  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className={`${FIELD} w-full wide:w-auto`}>
      <span id={`${id}-label`}>{t('unit')}</span>
      <div className={SEGMENT_GROUP}>
        {trendUnitSchema.options.map((option) => (
          <label key={option} className={PLAIN_OPTION}>
            <input
              ref={(element) => {
                radios.current[option] = element;
              }}
              type="radio"
              name={TREND_UNIT_FIELD}
              value={option}
              checked={chosen === option}
              onChange={change}
              onBlur={(event) => {
                if (event.relatedTarget !== null) UNIT_FOCUS.forget();
              }}
              className={SEGMENT_RADIO}
            />
            <span
              className={`${PLAIN_SEGMENT} ${chosen === option ? `font-semibold ${CHOSEN_SEGMENT}` : UNCHOSEN_SEGMENT}`}
            >
              {t(`units.${option}`)}
            </span>
          </label>
        ))}
      </div>
      {preset === null ? null : <input type="hidden" name={PRESET_FIELD} value={preset} />}
    </div>
  );
}
