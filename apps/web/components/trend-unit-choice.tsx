'use client';

import { TREND_UNIT_FIELD, trendUnitSchema, type TrendUnit } from '@repo/contracts';
import { PRESET_FIELD } from '@repo/core/entries';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useId, useState, type ChangeEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  CHOSEN_SEGMENT,
  FIELD,
  PLAIN_OPTION,
  PLAIN_SEGMENT,
  SEGMENT_GROUP,
  SEGMENT_RADIO,
  UNCHOSEN_SEGMENT,
} from './control-classes';

export type TrendUnitChoiceProps = {
  readonly unit: TrendUnit | undefined;
};

export function TrendUnitChoice({ unit }: TrendUnitChoiceProps): ReactNode {
  const t = useTranslations('incomeStatementTrend');
  const id = useId();
  const params = useSearchParams();
  const [given, setGiven] = useState(unit);
  const [chosen, setChosen] = useState(unit);
  const [preset, setPreset] = useState<string | null>(null);
  if (given !== unit) {
    setGiven(unit);
    setChosen(unit);
  }

  const change = (event: ChangeEvent<HTMLInputElement>): void => {
    const { form, value } = event.currentTarget;
    flushSync(() => {
      setChosen(trendUnitSchema.parse(value));
      setPreset(params.get(PRESET_FIELD));
    });
    form?.requestSubmit();
    setPreset(null);
  };

  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className={`${FIELD} w-full wide:w-auto`}>
      <span id={`${id}-label`}>{t('unit')}</span>
      <div className={SEGMENT_GROUP}>
        {trendUnitSchema.options.map((option) => (
          <label key={option} className={PLAIN_OPTION}>
            <input
              type="radio"
              name={TREND_UNIT_FIELD}
              value={option}
              checked={chosen === option}
              onChange={change}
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
